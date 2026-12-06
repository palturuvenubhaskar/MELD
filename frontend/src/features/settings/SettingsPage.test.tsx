import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPage } from './SettingsPage';

const workspaceState = vi.hoisted(() => ({
  current: null as { id: string; name: string } | null,
}));

const apiMock = vi.hoisted(() => ({
  providers: {
    list: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('@/features/workspace/WorkspaceContext', () => ({
  useWorkspace: () => ({ currentWorkspace: workspaceState.current }),
}));

vi.mock('@/lib/api', () => ({ api: apiMock }));

function renderPage() {
  return render(
    <MemoryRouter>
      <SettingsPage />
    </MemoryRouter>
  );
}

describe('SettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    workspaceState.current = { id: 'ws-1', name: 'Test workspace' };
    apiMock.providers.list.mockResolvedValue([]);
  });

  it('explains that a workspace is required instead of loading forever', async () => {
    workspaceState.current = null;

    renderPage();

    expect(await screen.findByText(/no workspace selected/i)).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows a credential creation error inside the dialog', async () => {
    apiMock.providers.create.mockRejectedValue(new Error('API key was rejected'));

    renderPage();
    await screen.findByText(/no credentials configured/i);

    await userEvent.click(screen.getAllByRole('button', { name: /add credential/i })[0]);

    const dialog = await screen.findByRole('dialog');
    await userEvent.selectOptions(within(dialog).getByLabelText(/provider/i), 'OPENROUTER');
    await userEvent.type(within(dialog).getByLabelText(/display name/i), 'My key');
    await userEvent.type(within(dialog).getByLabelText(/api key/i), 'sk-test-1234');
    await userEvent.click(within(dialog).getByRole('button', { name: /add credential/i }));

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent('API key was rejected');
    });
  });
});
