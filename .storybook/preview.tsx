import type { Preview } from '@storybook/react-vite';
import { withThemeByClassName } from '@storybook/addon-themes';
import { MemoryRouter } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { PRESETS, applyPalette } from '@/lib/theme/palette';
import '../src/index.css';

/**
 * Every story renders under the toolbar's palette and light/dark choice, so
 * the stories double as the palette's visual contrast check.
 */
const preview: Preview = {
  globalTypes: {
    palette: {
      description: 'User palette',
      toolbar: {
        title: 'Palette',
        icon: 'paintbrush',
        items: ['Default', ...PRESETS.map((p) => p.name)],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { palette: 'Default' },
  decorators: [
    (Story, context) => {
      const preset = PRESETS.find((p) => p.name === context.globals.palette);
      applyPalette(preset?.palette ?? null);
      return (
        <MemoryRouter>
          <TooltipProvider>
            <Story />
          </TooltipProvider>
        </MemoryRouter>
      );
    },
    withThemeByClassName({ themes: { light: 'light', dark: 'dark' }, defaultTheme: 'light' }),
  ],
  parameters: {
    layout: 'padded',
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    a11y: { test: 'error' },
  },
};

export default preview;
