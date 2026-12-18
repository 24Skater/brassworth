import * as React from 'react';
import { UploadCloud } from 'lucide-react';

import { cn } from '@/lib/utils';

export type FileRejectionReason = 'file-invalid-type' | 'file-too-large' | 'too-many-files';

export interface FileRejection {
  file: File;
  reason: FileRejectionReason;
}

export interface FileDropzoneProps {
  onFiles: (files: File[]) => void;
  onReject?: (rejections: FileRejection[]) => void;
  /** Same syntax as the native accept attribute, e.g. "image/*,application/pdf,.heic". */
  accept?: string;
  multiple?: boolean;
  maxSizeBytes?: number;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  className?: string;
  children?: React.ReactNode;
}

/** True when the file matches one of the comma-separated accept tokens (MIME, wildcard or extension). */
function fileMatchesAccept(file: File, accept?: string): boolean {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .some((token) => {
      if (token.startsWith('.')) return name.endsWith(token);
      if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1));
      return type === token;
    });
}

const FileDropzone = React.forwardRef<HTMLDivElement, FileDropzoneProps>(
  (
    {
      onFiles,
      onReject,
      accept,
      multiple = false,
      maxSizeBytes,
      disabled,
      id,
      'aria-label': ariaLabel = 'Upload files',
      className,
      children,
    },
    ref
  ) => {
    const inputRef = React.useRef<HTMLInputElement>(null);
    const [isDragging, setIsDragging] = React.useState(false);

    const handleFiles = (list: FileList | null) => {
      if (!list || disabled) return;
      const all = Array.from(list);
      const candidates = multiple ? all : all.slice(0, 1);
      const accepted: File[] = [];
      // Extras beyond a single-file zone are reported, not silently dropped.
      const rejected: FileRejection[] = (multiple ? [] : all.slice(1)).map((file) => ({
        file,
        reason: 'too-many-files' as const,
      }));
      for (const file of candidates) {
        if (!fileMatchesAccept(file, accept)) rejected.push({ file, reason: 'file-invalid-type' });
        else if (maxSizeBytes !== undefined && file.size > maxSizeBytes)
          rejected.push({ file, reason: 'file-too-large' });
        else accepted.push(file);
      }
      if (accepted.length) onFiles(accepted);
      if (rejected.length) onReject?.(rejected);
    };

    const open = () => {
      if (!disabled) inputRef.current?.click();
    };

    return (
      <div
        ref={ref}
        id={id}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel}
        aria-disabled={disabled || undefined}
        data-dragging={isDragging || undefined}
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          // Moving onto a child fires dragleave on the zone; only leaving it counts.
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-input bg-background p-6 text-center text-sm text-muted-foreground ring-offset-background transition-colors hover:border-primary/60 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          isDragging && 'border-primary bg-accent text-accent-foreground',
          disabled && 'pointer-events-none cursor-not-allowed opacity-50',
          className
        )}
      >
        {children ?? (
          <>
            <UploadCloud aria-hidden="true" className="h-8 w-8" />
            <span>
              <span className="font-medium text-foreground">Click to browse</span> or drag files
              here
            </span>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
    );
  }
);
FileDropzone.displayName = 'FileDropzone';

export { FileDropzone };
