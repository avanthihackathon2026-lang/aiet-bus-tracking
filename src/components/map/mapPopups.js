// HTML builders for Leaflet popups (Leaflet renders strings, so every value is escaped).
import { escapeHtml, initials, isHttpUrl, prettyPhone, telHref } from "@/lib/format";
import { isValidCoord } from "@/lib/geo";
import { liveStateLabel, liveStateOf, popupAvatarHtml } from "@/lib/mapUtils";

function liveStateBadge(state, telemetry, now) {
  const dot = `<span class="pop-dot pop-dot-${state}" aria-hidden="true"></span>`;
  return `${dot}<span class="pop-state pop-state-${state}">${escapeHtml(
    liveStateLabel(state, telemetry, now)
  )}</span>`;
}

/**
 * Popup for a bus marker: driver photo, name, bus number, phone (Call), live status,
 * fixed route + ordered stop list.
 */
export function buildBusPopupHtml({ bus, telemetry, isOwnBus = false, highlightStopId = null, now = Date.now() }) {
  const driver = bus?.driver || null;
  const state = liveStateOf(telemetry, now);
  const statusText = liveStateLabel(state, telemetry, now);
  const stops = Array.isArray(bus?.stops) ? bus.stops : [];

  const stopsHtml = stops.length
    ? `
      <div class="pop-stops-head"><span>Fixed route stops</span><span>${stops.length}</span></div>
      <ol class="pop-stops">
        ${stops
          .map((s, idx) => {
            const isYou = highlightStopId && s.id === highlightStopId;
            return `<li class="pop-stop-item${isYou ? " is-you" : ""}">
              <span class="pop-stop-idx">${idx + 1}</span>
              <span class="pop-stop-name">${escapeHtml(s.name)}${isYou ? ' <em class="pop-you-tag">Your stop</em>' : ""}</span>
            </li>`;
          })
          .join("")}
      </ol>`
    : "";

  return `
    <div class="pop">
      <div class="pop-head">
        ${popupAvatarHtml(driver)}
        <div class="pop-head-text">
          <div class="pop-title">${escapeHtml(bus?.bus_number || "AIET Bus")}${isOwnBus ? ' <span class="pop-you">YOUR BUS</span>' : ""}</div>
          <div class="pop-sub">${escapeHtml(bus?.route_name || "")}</div>
        </div>
      </div>
      <div class="pop-route">
        <div class="pop-kv"><span>Driver</span><span>${escapeHtml(driver?.full_name || "Not assigned")}</span></div>
        <div class="pop-kv"><span>Phone</span><span class="mono">${escapeHtml(prettyPhone(driver?.phone))}</span></div>
        <div class="pop-kv"><span>Status</span><span class="pop-state-line">${liveStateBadge(state, telemetry, now)}</span></div>
      </div>
      ${
        driver?.phone
          ? `<div class="pop-actions">
               <a class="pop-btn pop-btn-call" href="${escapeHtml(telHref(driver.phone))}">
                 <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                 Call driver
               </a>
             </div>`
          : ""
      }
      ${stopsHtml}
    </div>`;
}

/**
 * Popup for a boarding point pin.
 * When students are supplied (bus account / admin), lists students boarding there
 * with a one-tap Call button.
 */
export function buildStopPopupHtml({
  stop,
  bus,
  students = null,
  showStudents = false,
  isOwnStop = false,
  isMyBus = false,
  totalStops = null,
}) {
  const stopNo = Number.isFinite(Number(stop?.sequence_order)) ? Number(stop.sequence_order) : null;
  const subParts = [];
  if (bus?.bus_number) subParts.push(bus.bus_number);
  if (stopNo) subParts.push(`Stop ${stopNo}${totalStops ? ` of ${totalStops}` : ""}`);
  subParts.push("Boarding point");

  let body = "";
  if (isOwnStop) {
    body += `<div class="pop-note pop-note-blue">Your boarding stop — watch for ${escapeHtml(bus?.bus_number || "your bus")} here.</div>`;
  }
  if (showStudents) {
    const list = Array.isArray(students) ? students : [];
    if (list.length) {
      body += `
        <div class="pop-stops-head"><span>Students boarding here</span><span>${list.length}</span></div>
        <div class="pop-stop-list">
          ${list
            .map(
              (st) => `
            <div class="pop-student">
              <span class="pop-student-avatar" aria-hidden="true">${escapeHtml(initials(st.full_name))}</span>
              <span class="pop-student-text">
                <span class="pop-student-name">${escapeHtml(st.full_name)}</span>
                <span class="pop-student-meta">${escapeHtml(st.roll_number || "")}${st.roll_number && st.phone ? " · " : ""}${escapeHtml(
                  st.phone ? prettyPhone(st.phone) : ""
                )}</span>
              </span>
              ${
                st.phone
                  ? `<a class="pop-call-btn" href="${escapeHtml(telHref(st.phone))}" aria-label="Call ${escapeHtml(st.full_name)}">Call</a>`
                  : ""
              }
            </div>`
            )
            .join("")}
        </div>`;
    } else if (isMyBus || !bus) {
      body += `<div class="pop-note">No students are assigned to this boarding point yet.</div>`;
    }
  }

  return `
    <div class="pop">
      <div class="pop-head">
        <span class="pop-stop-emoji" aria-hidden="true"><img src="/openmoji/1F68F.svg" alt="" width="22" height="22" /></span>
        <div class="pop-head-text">
          <div class="pop-title">${escapeHtml(stop?.name || "Boarding point")}</div>
          <div class="pop-sub">${escapeHtml(subParts.join(" · "))}</div>
        </div>
      </div>
      ${body}
    </div>`;
}

/** Only render a coordinates string when it's valid; used for debugging / aria labels. */
export function safeCoords(point) {
  if (!point || !isValidCoord(point.lat, point.lng)) return "";
  return `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
}
