export function TitleEmblem() {
  return (
    <div className="flex flex-col items-start gap-2 [@media(max-height:500px)]:gap-1">
      {/* Custom inline SVG Howrah Bridge Cantilever Truss Emblem */}
      <svg
        viewBox="0 0 260 52"
        className="w-56 sm:w-60 h-11 sm:h-12 [@media(max-height:500px)]:w-40 [@media(max-height:500px)]:h-8"
        aria-hidden="true"
      >
        {/* Bridge Deck Baseline */}
        <line x1="6" y1="44" x2="254" y2="44" stroke="#F4B41A" strokeWidth="2.5" />
        {/* Left & Right Cantilever Towers */}
        <path
          d="M66 44 L74 8 L82 44 M178 44 L186 8 L194 44"
          fill="none"
          stroke="#F5EFE6"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Sweeping Cantilever Arch Chords */}
        <path
          d="M12 44 L74 10 L108 24 L152 24 L186 10 L248 44"
          fill="none"
          stroke="#F4B41A"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Vertical Suspension Hangers */}
        <path
          d="M42 29 V44 M94 18 V44 M118 24 V44 M130 24 V44 M142 24 V44 M166 18 V44 M218 29 V44"
          stroke="#F5EFE6"
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />
        {/* Subtle Tricolor Heritage Accent Strip */}
        <rect x="6" y="48" width="82" height="3" fill="#FF9933" />
        <rect x="88" y="48" width="84" height="3" fill="#F5EFE6" />
        <rect x="172" y="48" width="82" height="3" fill="#138808" />
      </svg>

      <div className="font-bengali text-lg sm:text-xl [@media(max-height:500px)]:text-base font-bold tracking-wide text-[#F4B41A] leading-none">
        কলকাতা স্ট্রাইক
      </div>

      <h1 className="font-display text-5xl sm:text-7xl [@media(max-height:500px)]:text-4xl font-extrabold tracking-tight text-[#F5EFE6] leading-[0.9] uppercase">
        KOLKATA STRIKE
      </h1>

      <p className="text-sm sm:text-base [@media(max-height:500px)]:text-xs text-[#D7CFC2] font-medium max-w-md leading-snug">
        The Streets of Kolkata. The Battlefield of India.
      </p>

      <div className="flex items-center gap-2 text-xs [@media(max-height:500px)]:text-[11px] text-[#A8A095] pt-0.5">
        <span className="font-semibold text-[#F4B41A]">Built by Dhrubo AI</span>
        <span aria-hidden="true">·</span>
        <span>Kolkata Edition</span>
      </div>
    </div>
  );
}
