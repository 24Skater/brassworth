import type { StorybookConfig } from '@storybook/react-vite';
import type { PluginOption } from 'vite';

const config: StorybookConfig = {
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y', '@storybook/addon-themes'],
  framework: { name: '@storybook/react-vite', options: {} },
  core: { disableTelemetry: true },
  async viteFinal(viteConfig) {
    // The PWA plugin writes a service worker into the build; in Storybook it
    // would cache the stories themselves. Everything else (aliases, React) stays.
    const isPwa = (p: PluginOption): boolean =>
      !!p && typeof p === 'object' && 'name' in p && String(p.name).startsWith('vite-plugin-pwa');
    const strip = (plugins: PluginOption[]): PluginOption[] =>
      plugins.filter((p) => !isPwa(p)).map((p) => (Array.isArray(p) ? strip(p) : p));
    return { ...viteConfig, plugins: strip(viteConfig.plugins ?? []) };
  },
};

export default config;
