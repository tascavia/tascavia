// A stop's marks of mine, by its key in the day (its date, its plan, the stop): done or
// skipped (design/README.md T1, T9). Done wins: a stop done is not skipped. Pure: a state
// in, a new state out; what the group did is js/trip/sync.js's (tickOf, withGroupMark).

const has = (state, kind, key) => !!(state && state[kind] && state[kind][key]);
export const isDone = (state, key) => has(state, "done", key);
export const isSkipped = (state, key) => !isDone(state, key) && has(state, "skipped", key);

/** Done or not: done, a skip of it goes. */
export function setDone(state, key, on){
  const done = {...(state.done || {})}, skipped = {...(state.skipped || {})};
  if(on){ done[key] = 1; delete skipped[key]; } else delete done[key];
  return {...state, done, skipped};
}

/** Skipped or not. */
export function setSkipped(state, key, on){
  const skipped = {...(state.skipped || {})};
  if(on) skipped[key] = 1; else delete skipped[key];
  return {...state, skipped};
}
