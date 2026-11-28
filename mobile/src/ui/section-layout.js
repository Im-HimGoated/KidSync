// Presentation only: never changes calendar data, searches, or form drafts.
function isCollapsed(state, id, fallback = false) {
  return Object.hasOwn(state.sections, id) ? state.sections[id] : state.all ?? fallback;
}
function toggleSection(state, id, fallback = false) {
  return { ...state, sections: { ...state.sections, [id]: !isCollapsed(state, id, fallback) } };
}
function setAll(collapsed) { return { all: collapsed, sections: {} }; }
module.exports = { isCollapsed, toggleSection, setAll };
