import { render } from '@testing-library/react-native';
import { Pressable, Text, TextInput, View } from 'react-native';

import { a11yProblems } from '../../../../test/a11yAudit';

describe('the accessibility audit itself', () => {
  it('finds unnamed controls, missing roles, unlabelled fields and small targets', async () => {
    await render(
      <View>
        <Pressable onPress={() => undefined} testID="no-name" accessibilityRole="button" />
        <Pressable onPress={() => undefined} testID="no-role">
          <Text>Go</Text>
        </Pressable>
        <Pressable onPress={() => undefined} accessibilityRole="button" accessibilityLabel="Tiny" style={{ height: 20 }} />
        <TextInput testID="bare-field" />
        <Pressable onPress={() => undefined} accessibilityRole="button" accessibilityLabel="Fine" style={{ height: 20 }} hitSlop={12} />
      </View>,
    );
    expect(a11yProblems()).toEqual(['no name: no-name (button)', 'no role: no-role', 'small target (20): Tiny', 'text field without a label: bare-field']);
  });
});
