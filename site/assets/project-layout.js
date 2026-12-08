let landingShift = 0;
let cardShift = 0;
export const getProjectLandingShift = () => cardShift;

// Balance the mobile card and caption independently as the description wraps.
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
    const mobile = root.clientWidth <= 700;
    const targetBottom = shadow.offsetTop - 8;
    const shift = mobile ? Math.max(0, targetBottom - arrowBottom) : 0;
    const baseCardCenter = root.clientHeight * 0.35559;
    // Lower the card independently while leaving space before the title on short phones.
    const extra = Math.max(0, Math.min(36, info.offsetTop - baseCardCenter - root.clientWidth * 0.25 - 24));
    const nextCardShift = mobile ? shift + extra : 0;
    root.style.setProperty('--project-card-center', (baseCardCenter + nextCardShift) + 'px');
    if (Math.abs(shift - landingShift) < 0.25 && Math.abs(nextCardShift - cardShift) < 0.25) return;
    landingShift = shift;
    cardShift = nextCardShift;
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
    landingShift = 0; cardShift = 0;
    root.style.removeProperty('--project-landing-shift');
    root.style.removeProperty('--project-card-center');
  };
}
