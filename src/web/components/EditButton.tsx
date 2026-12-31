import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';

/**
 * The button that starts editing a value in place. On a touch screen it also
 * takes a tap just outside it, so a finger has 44 px to hit.
 */
export function EditButton(
  props: Omit<ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>,
) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="relative not-italic any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-1.5"
      {...props}
    />
  );
}
