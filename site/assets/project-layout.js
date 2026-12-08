let landingShift = 0;
export const getProjectLandingShift = () => landingShift;

// Move the card and caption as one composition, regardless of description wrapping.
export function mountProjectLayout(root) {
  const info = root.querySelector('.project-info');
  const arrow = root.querySelector('.project-chevron svg');
  const shadow = root.querySelector('.project-shadow');
  if (!info || !arrow || !shadow) return () => {};
  let frame = 0, alive = true;
  function measure() {
    frame = 0;
    if (!alive) return;
    // Relative bounds exclude the caption's entrance animation and current shift.
    const arrowBottom = info.offsetTop + arrow.getBoundingClientRect().bottom - info.getBoundingClientRect().top;
    const targetBottom = shadow.offsetTop + shadow.offsetHeight * 0.35;
    const shift = root.clientWidth <= 700 ? Math.max(0, targetBottom - arrowBottom) : 0;
    if (Math.abs(shift - landingShift) < 0.25) return;
    landingShift = shift;
    root.style.setProperty('--project-landing-shift', shift + 'px');
    window.dispatchEvent(new Event('project:motion'));
  }
  function schedule() {if (alive && !frame) frame = requestAnimationFrame(measure);}
  const observer = new ResizeObserver(schedule);
  [root, info, shadow].forEach(el => observer.observe(el));
  window.addEventListener('resize', schedule);
  document.fonts?.ready.then(schedule);
  measure();
  return () => {
    alive = false; cancelAnimationFrame(frame); observer.disconnect();
    window.removeEventListener('resize', schedule);
    landingShift = 0; root.style.removeProperty('--project-landing-shift');
  };
}
