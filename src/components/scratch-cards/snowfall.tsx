/** Falling snow for the Christmas look. Pure CSS, no script, and it stops for people who ask their device for reduced motion. */
export function Snowfall() {
  const flakes = Array.from({ length: 28 }, (_, index) => ({
    left: `${(index * 37) % 100}%`,
    delay: `${(index * 0.7) % 9}s`,
    duration: `${8 + ((index * 3) % 7)}s`,
    size: `${6 + ((index * 5) % 9)}px`,
  }));
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
      <style>{`@keyframes scratch-snow { 0% { transform: translateY(-10vh); opacity: 0.9 } 100% { transform: translateY(110vh); opacity: 0.3 } } @media (prefers-reduced-motion: reduce) { .scratch-flake { animation: none !important } }`}</style>
      {flakes.map((flake, index) => (
        <span
          key={index}
          className="scratch-flake absolute top-0 rounded-full bg-white/80"
          style={{ left: flake.left, width: flake.size, height: flake.size, animation: `scratch-snow ${flake.duration} linear ${flake.delay} infinite` }}
        />
      ))}
    </div>
  );
}
