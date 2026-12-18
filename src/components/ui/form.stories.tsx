import type { Meta, StoryObj } from '@storybook/react-vite';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from './button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from './form';
import { Input } from './input';

const meta = {
  title: 'UI/Form',
  component: Form,
  tags: ['autodocs'],
} satisfies Meta<typeof Form>;

export default meta;
type Story = StoryObj<typeof meta>;

const schema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  location: z.string().min(1, 'Choose a location.'),
});
type Values = z.infer<typeof schema>;

const AddItemForm = ({ defaults }: { defaults: Values }) => {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
    mode: 'onChange',
  });
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(() => {})} className="w-80 space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Item name</FormLabel>
              <FormControl>
                <Input placeholder="Milwaukee M18 drill" {...field} />
              </FormControl>
              <FormDescription>How it appears in your inventory.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="location"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Location</FormLabel>
              <FormControl>
                <Input placeholder="Garage" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit">Add item</Button>
      </form>
    </Form>
  );
};

const noArgs = {} as React.ComponentProps<typeof Form>;

export const AddItem: Story = {
  args: noArgs,
  render: () => <AddItemForm defaults={{ name: '', location: '' }} />,
};

export const WithErrors: Story = {
  args: noArgs,
  render: function Render() {
    const form = useForm<Values>({
      resolver: zodResolver(schema),
      defaultValues: { name: 'M', location: '' },
    });
    return (
      <Form {...form}>
        <form
          ref={() => {
            void form.trigger();
          }}
          className="w-80 space-y-4"
        >
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Item name</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="location"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Location</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </form>
      </Form>
    );
  },
};
