import type { GrammarBoardContent } from './grammar';
import type { GrammarSlide } from './types';
import { supabase } from './supabase';

export type GrammarPreset = Omit<GrammarSlide, 'id' | 'kind' | 'content'> & { content: GrammarBoardContent };
export interface SavedGrammar { id: string; revision: number; block: GrammarPreset }

export async function listMyGrammar(academy: string, owner: string): Promise<SavedGrammar[]> {
  const { data, error } = await supabase.from('teacher_grammar_blocks').select('id,revision,block')
    .eq('academy_id', academy).eq('owner_id', owner).order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function insertGrammarDraft(academy: string, owner: string, id: string, block: GrammarPreset, signal?: AbortSignal) {
  const query = supabase.from('teacher_grammar_blocks').upsert({
    id, academy_id: academy, owner_id: owner, block,
  }, { onConflict: 'id', ignoreDuplicates: true });
  const { error } = await (signal ? query.abortSignal(signal) : query);
  if (error) throw error;
}

export async function saveMyGrammar(academy: string, owner: string, block: GrammarPreset, previous?: Pick<SavedGrammar,'id'|'revision'>) {
  const table = supabase.from('teacher_grammar_blocks');
  const query = previous
    ? table.update({ block, revision: previous.revision + 1 }).eq('id', previous.id).eq('revision', previous.revision)
        .eq('owner_id', owner).eq('academy_id', academy)
    : table.insert({ academy_id: academy, owner_id: owner, block });
  const { data, error } = await query.select('id,revision').single();
  if (error) throw error;
  return {id:String(data.id),revision:Number(data.revision),owner,academy};
}
