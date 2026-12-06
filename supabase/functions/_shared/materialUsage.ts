// One job per teacher action, one entry per provider call (including repairs).
// Only operational metadata belongs here. Source material and model output stay out.
export type MeterKind = 'scan' | 'topic' | 'worksheet' | 'grammar' | 'teaching' | 'video_words' | 'shadow';
type Usage = { input_tokens?: number; input_tokens_details?: {cached_tokens?:number}; output_tokens?: number };
export type ProviderAnswer = { model?: string; service_tier?: string; usage?: Usage };
type Attempt = { step:string; model:string; input:number|null; cached:number|null; output:number|null; usd:number|null };
const count = (n:unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n>=0 ? n : null;

export function pricedAttempt(step:string, model:string, answer:ProviderAnswer = {}):Attempt {
  const actual = answer.model || model;
  const input = count(answer.usage?.input_tokens);
  const cached = count(answer.usage?.input_tokens_details?.cached_tokens);
  const output = count(answer.usage?.output_tokens);
  // Standard OpenAI price per million tokens, USD. Snapshot the cost at call time.
  // https://developers.openai.com/api/docs/models/gpt-4.1-mini
  const knownRate = ['gpt-4.1-mini','gpt-4.1-mini-2025-04-14'].includes(actual)
    && (!answer.service_tier || answer.service_tier === 'default');
  const usd = knownRate && input !== null && cached !== null && cached <= input && output !== null
    ? ((input-cached)*0.40 + cached*0.10 + output*1.60)/1_000_000 : null;
  return {step,model:actual,input,cached,output,usd};
}

export class MaterialUsage {
  private readonly id = crypto.randomUUID();
  private readonly attempts:Attempt[] = [];
  constructor(private url:string,private key:string,private academy:string,private kind:MeterKind,private pages:number){}

  private async save(state:'running'|'failed'|'completed',delivered:number) {
    const row = {id:this.id,academy_id:this.academy,kind:this.kind,pages:this.pages,
      delivered_pages:delivered,state,attempts:this.attempts};
    for (let retry=0;retry<2;retry++) {
      try {
        const r=await fetch(this.url+'/rest/v1/academy_material_ai_jobs?on_conflict=id',{
          method:'POST',headers:{apikey:this.key,Authorization:'Bearer '+this.key,'Content-Type':'application/json',
            Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(row),signal:AbortSignal.timeout(4000)});
        if(r.ok)return;
      } catch { /* Repeat the identical snapshot with the same job id. */ }
    }
    throw new Error('Usage record unavailable');
  }

  async start(step:string,model:string) {
    this.attempts.push(pricedAttempt(step,model));
    await this.save('running',0);
    return this.attempts.length-1;
  }

  observed(index:number,answer:ProviderAnswer) {
    const {step,model}=this.attempts[index];
    this.attempts[index]=pricedAttempt(step,model,answer);
  }

  // The video endpoints use standard requests without explicit cache creation.
  // Only price a response whose model and billing units can be identified.
  videoWords(index:number,model:string,usage:{input_tokens?:number;output_tokens?:number;cache_read_input_tokens?:number;cache_creation_input_tokens?:number} = {}) {
    const base=count(usage.input_tokens), output=count(usage.output_tokens);
    const cached=count(usage.cache_read_input_tokens??0), created=count(usage.cache_creation_input_tokens??0);
    const input=base!==null && cached!==null && created!==null ? base+cached+created : null;
    const usd=/^claude-sonnet-5(?:-\d{8})?$/.test(model) && base!==null && output!==null && cached!==null && created===0
      ? (2*base + 0.20*cached + 10*output)/1_000_000 : null;
    this.attempts[index]={step:'video_words',model,input,cached,output,usd};
  }

  shadow(index:number,model:string,usage:{promptTokenCount?:number;cachedContentTokenCount?:number;candidatesTokenCount?:number;
    thoughtsTokenCount?:number;promptTokensDetails?:{modality:string;tokenCount:number}[];cacheTokensDetails?:{modality:string;tokenCount:number}[]} = {}) {
    const input=count(usage.promptTokenCount), cached=count(usage.cachedContentTokenCount??0);
    const visible=count(usage.candidatesTokenCount), thoughts=count(usage.thoughtsTokenCount??0);
    const output=visible!==null && thoughts!==null ? visible+thoughts : null;
    const audio = (total:number|null,details?:{modality:string;tokenCount:number}[]) => {
      if(total===0)return 0;
      if(!details?.length || details.some(d=>count(d.tokenCount)===null || !['TEXT','VIDEO','IMAGE','AUDIO'].includes(d.modality))
        || details.reduce((sum,d)=>sum+d.tokenCount,0)!==total)return null;
      return details.filter(d=>d.modality==='AUDIO').reduce((sum,d)=>sum+d.tokenCount,0);
    };
    const audioIn=audio(input,usage.promptTokensDetails), audioCache=audio(cached,usage.cacheTokensDetails);
    const usd=/^gemini-2\.5-flash(?:-\d{3})?$/.test(model) && input!==null && output!==null && cached!==null && cached<=input
      && audioIn!==null && audioCache!==null && audioCache<=audioIn
      ? ((input-cached-audioIn+audioCache)*0.30+(audioIn-audioCache)+(cached-audioCache)*0.03+audioCache*0.10+output*2.50)/1_000_000 : null;
    this.attempts[index]={step:'shadow',model,input,cached,output,usd};
  }

  async finish(success:boolean,delivered:number) {
    if(!this.attempts.length)return;
    try { await this.save(success?'completed':'failed',delivered); }
    catch { console.warn('[extract-textbook] incomplete usage record',this.id); }
  }
}
