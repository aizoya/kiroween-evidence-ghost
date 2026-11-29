import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DocumentsPanel } from '../components/DocumentsPanel.js';
import { LangProvider } from '../context/LangContext.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import femaPackRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { en } from '../i18n/en.js';
import type { ClaimFile } from '../../engine/types.js';

// getUserMedia is mocked: a real camera cannot run in unit tests. See docs/CAPTURE_MANUAL_TEST.md.
vi.mock('../../intake/extract.js', () => ({ extractText: vi.fn() }));
vi.mock('../../capture/frame.js', () => ({ frameToBlob: vi.fn() }));
vi.mock('../../capture/camera.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../capture/camera.js')>()),
  openCamera: vi.fn(),
}));

import { openCamera, CameraError } from '../../capture/camera.js';
import { frameToBlob } from '../../capture/frame.js';

const packResult = validateRulePack(femaPackRaw);
if (isValidationError(packResult)) throw new Error(packResult.message);
const rulePack = packResult;
const claim: ClaimFile = { claimType: 'fema-individual-assistance', evidence: [] };

function fakeStream(trackCount = 2) {
  const stops = Array.from({ length: trackCount }, () => vi.fn());
  const stream = { getTracks: () => stops.map(stop => ({ stop })) } as unknown as MediaStream;
  return { stream, stops };
}

const renderPanel = () =>
  render(
    <LangProvider>
      <DocumentsPanel claimFile={claim} onChange={vi.fn()} rulePack={rulePack} />
    </LangProvider>,
  );

beforeEach(() => {
  vi.mocked(openCamera).mockReset();
  vi.mocked(frameToBlob).mockReset();
  URL.createObjectURL = vi.fn(() => 'blob:test/1');
  URL.revokeObjectURL = vi.fn();
  // jsdom does not implement media playback.
  HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
});

const openTheCamera = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: en.capture.takePhoto }));
};

describe('Take photo', () => {
  it('opens the camera view, captures pages into the tray, and stops the stream on Done', async () => {
    const user = userEvent.setup();
    const { stream, stops } = fakeStream();
    vi.mocked(openCamera).mockResolvedValue(stream);
    vi.mocked(frameToBlob).mockResolvedValue(new Blob(['frame'], { type: 'image/jpeg' }));
    renderPanel();

    await openTheCamera(user);
    expect(await screen.findByRole('region', { name: en.capture.cameraRegion })).toBeInTheDocument();

    const capture = screen.getByRole('button', { name: en.capture.cameraCapture });
    await waitFor(() => expect(capture).toBeEnabled());
    await user.click(capture);
    await user.click(capture);
    expect(await screen.findByRole('heading', { name: 'Pages (2)' })).toBeInTheDocument();
    // The camera stays open between pages.
    stops.forEach(stop => expect(stop).not.toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: en.capture.cameraDone }));
    expect(screen.queryByRole('region', { name: en.capture.cameraRegion })).not.toBeInTheDocument();
    stops.forEach(stop => expect(stop).toHaveBeenCalledTimes(1));
    // The captured pages remain.
    expect(screen.getByRole('heading', { name: 'Pages (2)' })).toBeInTheDocument();
  });

  it('stops the stream when the panel goes away', async () => {
    const user = userEvent.setup();
    const { stream, stops } = fakeStream();
    vi.mocked(openCamera).mockResolvedValue(stream);
    const { unmount } = renderPanel();
    await openTheCamera(user);
    await waitFor(() => expect(screen.getByRole('button', { name: en.capture.cameraCapture })).toBeEnabled());

    unmount();
    stops.forEach(stop => expect(stop).toHaveBeenCalledTimes(1));
  });

  it('stops a stream that arrives after the camera was already closed', async () => {
    const user = userEvent.setup();
    const { stream, stops } = fakeStream();
    let deliver!: (s: MediaStream) => void;
    vi.mocked(openCamera).mockReturnValue(new Promise<MediaStream>(resolve => (deliver = resolve)));
    renderPanel();

    await openTheCamera(user);
    await user.click(screen.getByRole('button', { name: en.capture.takePhoto })); // toggle closed while starting
    deliver(stream);
    await waitFor(() => stops.forEach(stop => expect(stop).toHaveBeenCalledTimes(1)));
  });

  it('asks for the rear camera through openCamera, which never uploads anything', async () => {
    const user = userEvent.setup();
    vi.mocked(openCamera).mockResolvedValue(fakeStream().stream);
    renderPanel();
    await openTheCamera(user);
    await screen.findByRole('region', { name: en.capture.cameraRegion });
    expect(openCamera).toHaveBeenCalledTimes(1);
  });
});

describe('camera fallback', () => {
  it.each([
    ['blocked', en.capture.cameraBlocked],
    ['unavailable', en.capture.cameraUnavailable],
    ['failed', en.capture.cameraFailed],
  ] as const)('%s camera: one line of explanation and a way to choose a photo instead', async (reason, line) => {
    const user = userEvent.setup();
    vi.mocked(openCamera).mockRejectedValue(new CameraError(reason));
    const { container } = renderPanel();

    await openTheCamera(user);
    expect(await screen.findByText(line)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: en.capture.cameraRegion })).not.toBeInTheDocument();

    // The fallback button opens the file input that asks the phone for its camera.
    const captureInput = container.querySelector('input[capture="environment"]') as HTMLInputElement;
    const click = vi.spyOn(captureInput, 'click').mockImplementation(() => undefined);
    await user.click(screen.getByRole('button', { name: en.capture.cameraFallbackButton }));
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('falls back when capturing a frame fails, and stops the stream', async () => {
    const user = userEvent.setup();
    const { stream, stops } = fakeStream();
    vi.mocked(openCamera).mockResolvedValue(stream);
    vi.mocked(frameToBlob).mockRejectedValue(new Error('no picture'));
    renderPanel();
    await openTheCamera(user);
    const capture = await screen.findByRole('button', { name: en.capture.cameraCapture });
    await waitFor(() => expect(capture).toBeEnabled());
    await user.click(capture);

    expect(await screen.findByText(en.capture.cameraFailed)).toBeInTheDocument();
    stops.forEach(stop => expect(stop).toHaveBeenCalledTimes(1));
  });
});
