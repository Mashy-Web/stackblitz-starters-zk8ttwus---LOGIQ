// @vitest-environment jsdom
import { LEGACY_STORAGE_KEY } from '@arkendon/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import type { Backend } from '../src/backend';
import { createPracticeBackend } from '../src/backend/practice';

// jsdom may not implement modal dialogs.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};

const user = userEvent.setup();
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => user.click(button(name));
const topic = (name: string) => screen.getByRole('group', { name, hidden: true });
const rating = (name: string) =>
  within(topic(name)).getByRole('button', { pressed: true, hidden: true }).textContent;
const rate = (name: string, level: number) =>
  user.click(within(topic(name)).getByRole('button', { name: String(level), hidden: true }));

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function signUp(backend: Backend = createPracticeBackend()) {
  render(<App backend={backend} />);
  await press('Get Started');
  await user.type(screen.getByLabelText('Username'), 'Al');
  await user.type(screen.getByLabelText('Email Address'), 'A@b.com');
  await user.type(screen.getByLabelText('Password'), 'secret1');
  await press('Continue to Subject Setup');
  await screen.findByText(/Set Up Your GCSE Subjects/);
}

async function reachDashboard(backend?: Backend) {
  await signUp(backend);
  await press(/Proceed to Dashboard/);
  await screen.findByText('GCSE Retention Matrix');
}

describe('accounts', () => {
  it('keeps progress after signing out and back in, without storing the password', async () => {
    await reachDashboard();
    await rate("The UK's Coastal Landscape", 5);
    await waitFor(() => expect(rating("The UK's Coastal Landscape")).toBe('5'));
    await press('Sign Out');
    await screen.findByText('Sign In to Arkendon');
    await user.type(screen.getByLabelText('Email Address'), 'a@b.com');
    await user.type(screen.getByLabelText('Password'), 'secret1');
    await press('Sign In');
    await screen.findByText('GCSE Retention Matrix');
    expect(rating("The UK's Coastal Landscape")).toBe('5');
    expect(JSON.stringify({ ...localStorage })).not.toContain('secret1');
  });

  it('shows sign-in errors, and a failed email link', async () => {
    render(<App backend={{ ...createPracticeBackend(), linkError: 'Email link has expired' }} />);
    expect(screen.getByRole('alert').textContent).toContain('Email link has expired');
    await user.type(screen.getByLabelText('Email Address'), 'no@one.com');
    await user.type(screen.getByLabelText('Password'), 'x');
    await press('Sign In');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('No practice account'));
  });

  it('lets an unconfirmed student resend the email, and explains a failure to send', async () => {
    const resendVerification = vi
      .fn(async () => {})
      .mockRejectedValueOnce(new Error('Error sending confirmation email'));
    const signIn = async () => 'verify-email' as const;
    render(<App backend={{ ...createPracticeBackend(), linkError: 'x', signIn, resendVerification }} />);
    await user.type(screen.getByLabelText('Email Address'), 'a@b.com');
    await user.type(screen.getByLabelText('Password'), 'secret1');
    await press('Sign In');
    await screen.findByText('Check Your Inbox');
    await press('Resend Email');
    expect((await screen.findByRole('alert')).textContent).toContain('problem on our side');
    await press('Resend Email');
    await screen.findByText(/Email sent/);
    expect(resendVerification).toHaveBeenLastCalledWith('a@b.com');
  });

  it('asks for a new password when opened from a reset link', async () => {
    await reachDashboard();
    cleanup();
    const updatePassword = vi.fn(async () => {});
    render(<App backend={{ ...createPracticeBackend(), recovery: true, updatePassword }} />);
    await user.type(screen.getByLabelText('New Password'), 'newpass1');
    await press('Save New Password');
    await screen.findByText('GCSE Retention Matrix');
    expect(updatePassword).toHaveBeenCalledWith('newpass1');
  });
});

describe('onboarding', () => {
  it("lists the chosen board's topics and keeps same-named topics separate", async () => {
    await signUp();
    await user.selectOptions(screen.getByLabelText('Geography exam board'), 'Edexcel Spec B');
    const [first] = screen.getAllByLabelText('Quantitative Chemistry');
    await user.selectOptions(first!, '5');
    await user.selectOptions(screen.getByLabelText('Hazardous Earth'), '1');
    await press(/Proceed to Dashboard/);
    await screen.findByText('Geography (Edexcel Spec B)');
    expect(rating('Hazardous Earth')).toBe('1');
    const same = screen.getAllByRole('group', { name: 'Quantitative Chemistry', hidden: true });
    expect(
      same.map((g) => within(g).getByRole('button', { pressed: true, hidden: true }).textContent),
    ).toEqual(['5', '3']);
  });

  it('imports ownerless progress from the original site once confirmed', async () => {
    localStorage.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify({ undefined: { subjects: { Maths: { board: 'AQA', subtopics: { Algebra: 4 } } } } }),
    );
    await signUp();
    expect(screen.getByText(/only use it if it's yours/)).toBeTruthy();
    await press("It's Mine, Use It");
    await screen.findByText('Maths (AQA)');
    expect(rating('Algebra')).toBe('4');
    expect(rating('Number')).toBe('2');
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).toBe('{}');
  });
});

describe('dashboard', () => {
  it('keeps ratings when a board is changed and changed back', async () => {
    await reachDashboard();
    await rate('Natural Hazards', 5);
    for (const board of ['Edexcel Spec A', 'AQA']) {
      await press('+ Manage Subjects');
      await user.selectOptions(screen.getByLabelText('Geography exam board'), board);
      await press('Save Changes');
      await screen.findByText(`Geography (${board})`);
    }
    expect(rating('Natural Hazards')).toBe('5');
  });

  it('shows the latest rating when another device changed it first', async () => {
    const backend = createPracticeBackend();
    await reachDashboard(backend);
    await backend.saveRating({ topicId: 'maths-aqa/number', confidence: 1 }, 1);
    await rate('Number', 5);
    await screen.findByText(/changed on another device/);
    expect(rating('Number')).toBe('1');
  });

  it('saves settings', async () => {
    await reachDashboard();
    await press(/Settings/);
    const name = screen.getByLabelText('Username');
    await user.clear(name);
    await user.type(name, 'Alex');
    await press('Save & Close');
    await screen.findByText('Alex');
  });
});

describe('timer', () => {
  it('pauses, retries a failed save once, credits the minutes and asks for a rating', async () => {
    const practice = createPracticeBackend();
    const addSession = vi.fn(practice.addSession).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await reachDashboard({ ...practice, addSession });

    vi.useFakeTimers();
    const click = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)));
    const pass = (minutes: number) => act(() => vi.advanceTimersByTimeAsync(minutes * 60_000 + 500));

    fireEvent.click(screen.getAllByRole('button', { name: 'Review Now' })[0]!);
    fireEvent.change(screen.getByLabelText(/Set Duration/), { target: { value: '10' } });
    await click('Start Timer');
    await pass(4);
    await click('Pause Timer');
    await pass(60);
    expect(screen.getByRole('timer').textContent).toMatch(/^0[56]:/);
    expect(screen.getByLabelText<HTMLInputElement>(/Set Duration/).disabled).toBe(true);
    await click('Resume Timer');
    await pass(6);

    expect(screen.getByRole('alert').textContent).toContain("can't reach the server");
    await click('Try Again');
    expect(addSession.mock.calls[0]![0].id).toBe(addSession.mock.calls[1]![0].id);
    await click('5 - Mastered');
    expect(screen.queryByText(/Session Complete/)).toBeNull();
    expect(screen.getByText(/Today:/).textContent).toContain('10');
    expect(rating('Cells and Microscopy')).toBe('5');
  });
});
