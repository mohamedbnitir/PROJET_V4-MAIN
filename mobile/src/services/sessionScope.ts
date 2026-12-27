let generation = 0;
const resets = new Set<() => void>();

export const sessionScope = {
  current: () => generation,
  isCurrent: (value: number) => value === generation,
  onReset: (reset: () => void) => { resets.add(reset); },
  reset: () => {
    generation += 1;
    resets.forEach((reset) => reset());
  },
};
