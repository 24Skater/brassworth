import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileDropzone } from '@/components/ui/file-dropzone';

const MB = 1024 * 1024;

function file(name: string, type: string, size = 10) {
  const f = new File(['x'], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
}

function setup(multiple = true) {
  const onFiles = vi.fn();
  const onReject = vi.fn();
  render(
    <FileDropzone
      aria-label="Upload receipts"
      accept="image/*,application/pdf"
      multiple={multiple}
      maxSizeBytes={5 * MB}
      onFiles={onFiles}
      onReject={onReject}
    />
  );
  const zone = screen.getByRole('button', { name: 'Upload receipts' });
  const input = zone.querySelector('input[type="file"]') as HTMLInputElement;
  return { onFiles, onReject, zone, input };
}

describe('FileDropzone', () => {
  it('accepts matching files from the file picker', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { onFiles, onReject, input } = setup();
    const receipt = file('receipt.pdf', 'application/pdf');
    const photo = file('drill.jpg', 'image/jpeg');

    await user.upload(input, [receipt, photo]);

    expect(onFiles).toHaveBeenCalledWith([receipt, photo]);
    expect(onReject).not.toHaveBeenCalled();
  });

  it('rejects the wrong type and files over the size limit', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { onFiles, onReject, input } = setup();
    const ok = file('drill.png', 'image/png');
    const wrongType = file('notes.txt', 'text/plain');
    const tooBig = file('scan.pdf', 'application/pdf', 6 * MB);

    await user.upload(input, [ok, wrongType, tooBig]);

    expect(onFiles).toHaveBeenCalledWith([ok]);
    expect(onReject).toHaveBeenCalledWith([
      { file: wrongType, reason: 'file-invalid-type' },
      { file: tooBig, reason: 'file-too-large' },
    ]);
  });

  it('handles dropped files and shows the drag-over state', () => {
    const { onFiles, zone } = setup();
    const photo = file('ladder.webp', 'image/webp');

    fireEvent.dragOver(zone);
    expect(zone).toHaveAttribute('data-dragging', 'true');

    fireEvent.drop(zone, { dataTransfer: { files: [photo] } });
    expect(zone).not.toHaveAttribute('data-dragging');
    expect(onFiles).toHaveBeenCalledWith([photo]);
  });

  it('takes only the first file when not multiple, and reports the rest', () => {
    const { onFiles, onReject, zone } = setup(false);
    const a = file('a.png', 'image/png');
    const b = file('b.png', 'image/png');

    fireEvent.drop(zone, { dataTransfer: { files: [a, b] } });
    expect(onFiles).toHaveBeenCalledWith([a]);
    expect(onReject).toHaveBeenCalledWith([{ file: b, reason: 'too-many-files' }]);
  });

  it('opens the file browser from the keyboard', async () => {
    const user = userEvent.setup();
    const { zone, input } = setup();
    const click = vi.spyOn(input, 'click');

    zone.focus();
    await user.keyboard('{Enter}');
    expect(click).toHaveBeenCalled();
  });
});
