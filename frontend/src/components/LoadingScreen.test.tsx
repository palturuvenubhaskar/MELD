import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LoadingButton } from './LoadingScreen';

/**
 * docs/TEST.md §6: buttons must not look busy when they are only disabled.
 * A disabled submit button (e.g. "Run test" with an empty input) previously
 * rendered the loading spinner forever and hid its label.
 */
describe('LoadingButton', () => {
  it('keeps its label and is not busy when only disabled', () => {
    render(<LoadingButton disabled>Run test</LoadingButton>);

    const button = screen.getByRole('button', { name: 'Run test' });
    expect(button).toBeDisabled();
    expect(button).not.toHaveAttribute('aria-busy', 'true');
  });

  it('shows a busy state and hides the label while loading', () => {
    const { container } = render(<LoadingButton loading>Save</LoadingButton>);

    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).not.toHaveTextContent('Save');
    expect(container.querySelector('.animate-spin')).not.toBeNull();
  });
});
