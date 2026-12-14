export interface IconState<T> {
  value: T;
  label: string;
  path: string;
  active?: boolean;
}

export function bindIconCycle<T>(
  button: HTMLButtonElement,
  states: readonly [IconState<T>, ...IconState<T>[]],
  onChange: (value: T) => void,
) {
  const path = button.querySelector("svg path")!;
  let index = 0;

  function display(value: T) {
    index = states.findIndex(state => state.value === value);
    if (index < 0) throw new Error("Unknown icon button state");
    const state = states[index];
    const next = states[(index + 1) % states.length];
    path.setAttribute("d", state.path);
    button.toggleAttribute("data-active", !!state.active);
    button.title = `${state.label}. Switch to ${next.label.toLowerCase()}`;
    button.setAttribute("aria-label", button.title);
  }

  display(states[0].value);
  button.onclick = () => {
    const next = states[(index + 1) % states.length];
    display(next.value);
    onChange(next.value);
  };
  return display;
}
