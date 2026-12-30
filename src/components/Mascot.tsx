import React from 'react'
import { useSlicerStore } from '../store/useSlicerStore'

export const Mascot: React.FC = () => {
  const mascotMood = useSlicerStore((s) => s.mascotMood)
  const mascotMessage = useSlicerStore((s) => s.mascotMessage)
  const isSlicing = useSlicerStore((s) => s.isSlicing)
  const sliceProgress = useSlicerStore((s) => s.sliceProgress)

  return (
    <div className="pointer-events-none fixed bottom-4 right-5 z-30 flex items-end gap-3">
      {/* Speech Bubble */}
      <div className="pointer-events-auto max-w-[260px] rounded-2xl border-2 border-[#FFD1E2] bg-white/95 px-3.5 py-2.5 text-xs leading-relaxed text-[#4A3540] shadow-lg backdrop-blur">
        <div className="font-semibold text-[#FF5C93]">切切小喷头 🍡</div>
        <div className="mt-0.5">{mascotMessage}</div>
        {isSlicing && sliceProgress && (
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#FFE3ED]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FF8FB1] to-[#7DD3C0] transition-all duration-300"
              style={{ width: `${sliceProgress.percent}%` }}
            />
          </div>
        )}
      </div>

      {/* Nozzle Mascot SVG */}
      <div
        className={`relative flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#FFB8D0] bg-gradient-to-b from-[#FFF0F5] to-[#FFD6E6] shadow-md ${
          mascotMood === 'slicing'
            ? 'animate-pop'
            : mascotMood === 'happy'
              ? 'animate-float'
              : 'animate-float'
        }`}
      >
        {mascotMood === 'slicing' && (
          <div className="animate-spin-slow absolute -inset-1.5 rounded-full border-2 border-dashed border-[#FF6B9D]" />
        )}
        <svg viewBox="0 0 64 64" className="h-12 w-12">
          {/* Filament bow on top */}
          <path
            d="M22 14 C16 6, 26 4, 32 12 C38 4, 48 6, 42 14 Z"
            fill="#FF6B9D"
          />
          {/* Hotend body */}
          <rect x="16" y="14" width="32" height="28" rx="11" fill="#FFFFFF" stroke="#FF8FB1" strokeWidth="2.5" />
          {/* Brass nozzle tip */}
          <path d="M24 42 L40 42 L35 54 L29 54 Z" fill="#FFD166" stroke="#E0A82E" strokeWidth="2" />
          {/* Cheeks */}
          <ellipse cx="22" cy="31" rx="3.2" ry="2" fill="#FFB3CC" opacity="0.85" />
          <ellipse cx="42" cy="31" rx="3.2" ry="2" fill="#FFB3CC" opacity="0.85" />
          {/* Eyes */}
          {mascotMood === 'happy' ? (
            <>
              <path d="M22 26 Q25 22 28 26" fill="none" stroke="#4A3540" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M36 26 Q39 22 42 26" fill="none" stroke="#4A3540" strokeWidth="2.4" strokeLinecap="round" />
            </>
          ) : mascotMood === 'sad' ? (
            <>
              <circle cx="25" cy="27" r="2.2" fill="#4A3540" />
              <circle cx="39" cy="27" r="2.2" fill="#4A3540" />
              <path d="M28 35 Q32 31 36 35" fill="none" stroke="#4A3540" strokeWidth="2" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="25" cy="26" r="2.5" fill="#4A3540" />
              <circle cx="26" cy="25" r="0.8" fill="#FFF" />
              <circle cx="39" cy="26" r="2.5" fill="#4A3540" />
              <circle cx="40" cy="25" r="0.8" fill="#FFF" />
            </>
          )}
          {/* Mouth */}
          {mascotMood !== 'sad' && (
            <path d="M29 32 Q32 36 35 32" fill="none" stroke="#FF5C93" strokeWidth="2.2" strokeLinecap="round" />
          )}
        </svg>
        {mascotMood === 'happy' && (
          <span className="absolute -top-1 -right-1 text-sm">✨</span>
        )}
      </div>
    </div>
  )
}
