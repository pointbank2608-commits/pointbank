export const channelPaths = {instagram:'ig', youtube:'yt', tiktok:'tt'} as const;
export type SocialChannel = keyof typeof channelPaths;
export type DemoTarget = 'home'|'wheel'|'matchup'|'quiz';
export type PostLink = {post_key:string; title:string; demo:DemoTarget};
export type PostStats = PostLink & {channel:SocialChannel; listed:boolean; visitors:number; profile_visitors:number; players:number; signups:number; games:number};

export function postPath(channel:SocialChannel,key?:string) {
  return '/go/'+channelPaths[channel]+(key?'/'+encodeURIComponent(key):'');
}
export function publicPostUrl(channel:SocialChannel,key?:string) {
  return 'https://classddak.com'+postPath(channel,key);
}
