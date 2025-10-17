import { useEffect } from "react";

export default function ImageModal({ imageUrl, onClose, onNext, onPrev }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onNext();
      if (e.key === "ArrowLeft") onPrev();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, onNext, onPrev]);

  if (!imageUrl) return null;

  return (
    <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50">
      {/* Close Button */}
      <button
        onClick={onClose}
        className="absolute top-5 right-5 text-white text-3xl font-bold hover:scale-110 transition-transform"
      >
        ×
      </button>

      {/* Prev Button */}
      <button
        onClick={onPrev}
        className="absolute left-4 md:left-10 text-white text-4xl font-bold hover:scale-125 transition-transform select-none"
      >
        ‹
      </button>

      {/* Next Button */}
      <button
        onClick={onNext}
        className="absolute right-4 md:right-10 text-white text-4xl font-bold hover:scale-125 transition-transform select-none"
      >
        ›
      </button>

      {/* Image */}
      <img
        src={imageUrl}
        alt="Preview"
        className="max-h-[90vh] max-w-[90vw] object-contain rounded-lg shadow-lg"
      />
    </div>
  );
}

