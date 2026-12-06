import { barsOf, deltaOf, tilesOf } from '../rules';

describe('report rules', () => {
  it.each([
    [30, 25, { text: '+20%', tone: 'up' }],
    [5, 10, { text: '-50%', tone: 'down' }],
    [18, 18, { text: '0%', tone: 'flat' }],
    [7, 3, { text: '+133%', tone: 'up' }],
  ])('change from %i (before %i)', (current, previous, delta) => {
    expect(deltaOf(current, previous)).toEqual(delta);
  });

  it('shows no change when the period before had nothing', () => {
    expect(deltaOf(4, 0)).toBeNull();
    expect(deltaOf(0, 0)).toBeNull();
  });

  it('builds the four canvas tiles in order', () => {
    const tiles = tilesOf({ totals: { visitors: 30, checkedIn: 12, checkedOut: 18, pending: 5 }, previous: { visitors: 25, checkedIn: 0, checkedOut: 16, pending: 10 } });
    expect(tiles.map((x) => [x.key, x.value, x.delta?.text ?? null])).toEqual([
      ['visitors', 30, '+20%'],
      ['checkedIn', 12, null],
      ['checkedOut', 18, '+13%'],
      ['pending', 5, '-50%'],
    ]);
  });

  it('scales bars to the busiest slot and marks it', () => {
    const bars = barsOf([
      { label: '8a', count: 2 },
      { label: '10a', count: 4 },
      { label: '12p', count: 0 },
    ]);
    expect(bars.map((b) => [b.height, b.peak])).toEqual([
      [0.5, false],
      [1, true],
      [0, false],
    ]);
    expect(barsOf([{ label: '8a', count: 0 }])[0]).toMatchObject({ height: 0, peak: false });
  });
});
