import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card, CardContent } from './card';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from './carousel';

const meta = {
  title: 'UI/Carousel',
  component: Carousel,
  tags: ['autodocs'],
  argTypes: { orientation: { control: 'select', options: ['horizontal', 'vertical'] } },
} satisfies Meta<typeof Carousel>;

export default meta;
type Story = StoryObj<typeof meta>;

const photos = ['Front of drill', 'Serial plate', 'Battery pack', 'Carry case', 'Receipt'];

const Slides = () => (
  <>
    <CarouselContent>
      {photos.map((p) => (
        <CarouselItem key={p}>
          <Card>
            <CardContent className="flex aspect-video items-center justify-center p-6 text-sm text-muted-foreground">
              {p}
            </CardContent>
          </Card>
        </CarouselItem>
      ))}
    </CarouselContent>
    <CarouselPrevious />
    <CarouselNext />
  </>
);

export const Default: Story = {
  render: (args) => (
    <div className="mx-auto w-full max-w-xs">
      <Carousel {...args} aria-label="Milwaukee M18 drill photos">
        <Slides />
      </Carousel>
    </div>
  ),
};

export const Vertical: Story = {
  args: { orientation: 'vertical' },
  render: (args) => (
    <div className="mx-auto w-full max-w-xs py-12">
      <Carousel {...args} aria-label="Item photos">
        <CarouselContent className="-mt-1 h-[200px]">
          {photos.map((p) => (
            <CarouselItem key={p} className="pt-1 basis-1/2">
              <Card>
                <CardContent className="flex items-center justify-center p-6 text-sm">
                  {p}
                </CardContent>
              </Card>
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious />
        <CarouselNext />
      </Carousel>
    </div>
  ),
};

export const Looping: Story = {
  args: { opts: { loop: true, align: 'start' } },
  render: (args) => (
    <div className="mx-auto w-full max-w-sm">
      <Carousel {...args} aria-label="Receipts">
        <CarouselContent>
          {['Home Depot', "Lowe's", 'Harbor Freight', 'Amazon'].map((s) => (
            <CarouselItem key={s} className="basis-1/2">
              <Card>
                <CardContent className="flex aspect-square items-center justify-center p-4 text-sm">
                  {s}
                </CardContent>
              </Card>
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious />
        <CarouselNext />
      </Carousel>
    </div>
  ),
};
