// Loaded with <script defer>: the DOM is parsed before this runs.
const ONE_SECOND = 1000;
// PAL 625/50: 25 frames/s (50 interlaced fields/s), 40 ms per frame and
// 20 ms per field. 1000 ms is an exact multiple of 40 ms (25 frames per
// second), so an epoch-aligned 40 ms grid puts a frame exactly on every
// second boundary.
const FPS = 25;
const FRAME_MS = ONE_SECOND / FPS;
const RELOAD_INTERVAL = 600000;

const SVG_NS = "http://www.w3.org/2000/svg";
const CX = 200, CY = 200, R = 160;
const DOT_COUNT = 60;

// Generate 60 individual second dots, hidden until the first update
const dotsGroup = document.getElementById("second-dots");
const dots = [];
for (let i = 0; i < DOT_COUNT; i++) {
  const angle = (i / DOT_COUNT) * 2 * Math.PI - Math.PI / 2;
  const dot = document.createElementNS(SVG_NS, "circle");
  dot.setAttribute("cx", CX + R * Math.cos(angle));
  dot.setAttribute("cy", CY + R * Math.sin(angle));
  dot.setAttribute("r", 3.5);
  dot.setAttribute("class", "second-dot");
  dot.style.display = "none";
  dotsGroup.appendChild(dot);
  dots.push(dot);
}

const pad = (num) => String(num).padStart(2, "0");

const $hours = document.querySelector("svg .hours");
const $colon = document.querySelector("svg .colon");
const $minutes = document.querySelector("svg .minutes");
const $seconds = document.querySelector("svg .seconds");

let lastSecond = -1;
let lastBlink = -1;

const updateClock = () => {
  // Viewer's local time
  const now = new Date();
  const sec = now.getSeconds();
  const ms = now.getMilliseconds();

  const hours = pad(now.getHours());
  const minutes = pad(now.getMinutes());
  const seconds = pad(sec);

  if ($hours && hours !== $hours.textContent) $hours.textContent = hours;
  if ($minutes && minutes !== $minutes.textContent)
    $minutes.textContent = minutes;
  if ($seconds && seconds !== $seconds.textContent)
    $seconds.textContent = seconds;

  // 1Hz blinking colon, written only when the state flips
  const blink = ms < 500 ? 1 : 0;
  if ($colon && blink !== lastBlink) {
    lastBlink = blink;
    $colon.style.opacity = blink;
  }

  // Seconds ring: position 0 (=60) is the dual-function digit,
  // lit at start (sec 0) and completing the full circle at sec 59
  // sec 0  -> lit: position 0       (first second)
  // sec 1  -> lit: positions 0-1    (second second)
  // sec 59 -> lit: positions 0-59   (full circle)
  if (sec !== lastSecond) {
    if (sec < lastSecond) {
      // Wrapped past second 59: only position 0 stays lit
      for (let i = 0; i < DOT_COUNT; i++) {
        dots[i].style.display = i <= sec ? "block" : "none";
      }
    } else {
      // Only the dots lit during this second need a write
      for (let i = lastSecond + 1; i <= sec; i++) {
        dots[i].style.display = "block";
      }
    }
    lastSecond = sec;
  }

  // Frame-accurate scheduling: sleep until the next 40 ms boundary of the UTC
  // epoch instead of a fixed 40 ms after this callback, so timer jitter never
  // accumulates and every second flip lands on a frame boundary. Background
  // tabs throttle timers (>= 1 s); the loop resynchronises to the next
  // boundary on the first tick after wake.
  const delay = FRAME_MS - (Date.now() % FRAME_MS);
  setTimeout(updateClock, delay);
};

updateClock();

// Periodic reload prevents long-term timer/clock accumulation drift
setTimeout(() => location.reload(), RELOAD_INTERVAL);
