import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { fn } from 'storybook/test';
import { ColorSwatch } from './color-swatch';

const presets = ['#b45309', '#1d4ed8', '#15803d', '#7c3aed', '#be123c', '#0f766e'];

const meta = {
  title: 'UI/ColorSwatch',
  component: ColorSwatch,
  tags: ['autodocs'],
  args: { label: 'Primary', value: '#b45309', onChange: fn() },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <ColorSwatch
        {...args}
        value={value}
        onChange={(hex) => {
          setValue(hex);
          args.onChange(hex);
        }}
      />
    );
  },
} satisfies Meta<typeof ColorSwatch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithPresets: Story = {
  args: { presets, description: 'Buttons, links and focus rings.' },
};

export const CustomValue: Story = {
  name: 'Custom value (no preset selected)',
  args: { value: '#334155', presets },
};

export const Palette: Story = {
  name: 'Three-colour palette',
  render: function Render() {
    const [colors, setColors] = useState({
      primary: '#b45309',
      secondary: '#1d4ed8',
      accent: '#15803d',
    });
    return (
      <div className="grid gap-6 sm:grid-cols-3">
        {(Object.keys(colors) as (keyof typeof colors)[]).map((key) => (
          <ColorSwatch
            key={key}
            id={`palette-${key}`}
            label={key.charAt(0).toUpperCase() + key.slice(1)}
            value={colors[key]}
            presets={presets}
            onChange={(hex) => setColors((c) => ({ ...c, [key]: hex }))}
          />
        ))}
      </div>
    );
  },
};
