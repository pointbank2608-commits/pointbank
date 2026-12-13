import { createContext } from 'react';
import { supabase } from '../../lib/supabase';

export type Choice = 'unset' | 'enabled' | 'recording_only';
export type Setting = { choice: Choice; guardian_allowed: boolean; setup_seen?: boolean };
export type Account = { token: string | null; parent?: boolean; homework?: string; beforeRedirect?: boolean };
type SpeechAccess = {
  authorize: () => Promise<true|'setting'|'guardian'|'recording_only'>;
  open: () => void;
  prompting: boolean;
};

export const SpeechContext = createContext<SpeechAccess | null>(null);

export async function preference({ token, parent, homework }: Account, choice: Choice | null, guardian?: {name:string;phone:string}): Promise<Setting> {
  if (!token) throw Error('expired');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), choice === null ? 3500 : 12000);
  try {
    const args = { p_token: token, p_choice: choice };
    const response = await (guardian && !parent
      ? supabase.rpc('student_confirm_guardian_speech',{p_token:token,p_homework:homework??null,p_name:guardian.name,p_phone:guardian.phone,p_version:1})
      : parent
      ? supabase.rpc('parent_speech_preference', args)
      : supabase.rpc('student_speech_preference', { ...args, p_homework: homework ?? null })
    ).abortSignal(controller.signal);
    const result = response.data;
    if (response.error || !result || !['unset', 'enabled', 'recording_only'].includes(result.choice)
      || typeof result.guardian_allowed !== 'boolean' || (guardian ? !result.guardian_allowed : parent
        ? choice && result.guardian_allowed !== (choice==='enabled')
        : choice && choice !== 'unset' && result.choice !== choice)) {
      throw Error('speech_preference');
    }
    return result;
  } finally {
    clearTimeout(timeout);
  }
}
