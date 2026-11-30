import { useRef } from 'react';
import { RiCloseLine, RiImageAddLine } from '@remixicon/react';

export const MAX_IMAGES = 5; // pictures per ticket or comment

type ImagePickerProps = {
  images: File[];
  onChange: (images: File[]) => void;
  onTooMany: () => void; // called when more than 5 pictures were chosen
  disabled?: boolean;
};

// The "Add pictures" button with the chosen files under it (up to 5).
// Used on the new ticket page and in the comment box.
export function ImagePicker({ images, onChange, onTooMany, disabled }: ImagePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  // Add the chosen pictures to the list, but never more than 5
  function addImages(files: FileList | null) {
    const all = [...images, ...Array.from(files || [])];
    if (all.length > MAX_IMAGES) {
      onTooMany();
    }
    onChange(all.slice(0, MAX_IMAGES));

    // Clear the file box, so the same file can be chosen again
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }

  function removeImage(index: number) {
    onChange(images.filter((_, i) => i !== index));
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px]">
      {images.length < MAX_IMAGES && (
        <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-2.5 font-medium text-zinc-700 hover:bg-stone-50">
          <RiImageAddLine className="size-4" />
          Add pictures
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/gif,image/webp"
            disabled={disabled}
            onChange={(event) => addImages(event.target.files)}
            className="sr-only"
          />
        </label>
      )}
      {images.map((image, index) => (
        <span
          key={index}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200 bg-white pl-2.5 pr-1 text-zinc-600"
        >
          {image.name}
          <button
            type="button"
            onClick={() => removeImage(index)}
            aria-label={`Remove ${image.name}`}
            className="rounded p-0.5 text-zinc-500 hover:bg-stone-100 hover:text-zinc-900"
          >
            <RiCloseLine className="size-4" />
          </button>
        </span>
      ))}
      <span className="text-zinc-500">
        {images.length} / {MAX_IMAGES}
      </span>
    </div>
  );
}

// The saved pictures as small squares. Click one to open it full size in a new tab.
export function ImageGallery({ urls, altText }: { urls: string[]; altText: string }) {
  if (urls.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {urls.map((url, index) => (
        <a key={url} href={url} target="_blank" rel="noreferrer">
          <img
            src={url}
            alt={`${altText} ${index + 1}`}
            className="size-28 rounded-lg border border-zinc-200 object-cover"
          />
        </a>
      ))}
    </div>
  );
}
