import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';

/**
 * The button that starts editing a value in place: a quiet text link for a
 * mouse. Where there is a touch screen it is an outlined button, which takes
 * a tap up to 4 px outside it, so a finger has 44 px to hit.
 */
export function EditButton(props: Omit<ComponentProps<typeof Button>, 'variant' | 'className'>) {
  return (
    <Button
      type="button"
      variant="link"
      className="h-auto p-0 text-xs font-normal text-muted-foreground not-italic hover:text-foreground any-pointer-coarse:relative any-pointer-coarse:h-9 any-pointer-coarse:min-w-11 any-pointer-coarse:border any-pointer-coarse:px-3 any-pointer-coarse:text-sm any-pointer-coarse:text-foreground any-pointer-coarse:hover:no-underline any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-1"
      {...props}
    />
  );
}
