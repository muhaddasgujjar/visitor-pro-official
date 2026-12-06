/**
 * Milestone 8, performance on a mid-range Android phone: long lists keep fewer screens of rows mounted
 * (the default window is 21 screens) and render in small batches, so scrolling stays smooth with less
 * memory. Spread onto every FlatList of visitors, passes and alerts.
 */
export const listTuning = {
  windowSize: 9,
  maxToRenderPerBatch: 8,
  updateCellsBatchingPeriod: 50,
  removeClippedSubviews: true,
} as const;
