# SNS별 조회수 동기화

어드민의 **SNS별 유입** 표는 채널 콘텐츠의 조회수와 같은 집계일에 발생한 첫 유입 브라우저 수를 비교한다. 조회수에는 반복 시청이 포함된다. 자료가 없는 날은 제외하고, 조회수가 0이거나 비교 가능한 날짜가 없으면 비율을 비워 둔다. 게시물 전용 링크 등록은 기존 발행 절차를 따른다.

## 운영 연결

아래 값은 해당 수업뚝딱 계정의 **Supabase Edge Function Secrets**에 설정한다. 브라우저 환경변수에는 넣지 않는다.

| 채널 | 서버 설정 | 조회 자료 |
| --- | --- | --- |
| 유튜브 | `SOCIAL_YOUTUBE_CHANNEL_ID`, `SOCIAL_GOOGLE_CLIENT_ID`, `SOCIAL_GOOGLE_CLIENT_SECRET`, `SOCIAL_YOUTUBE_REFRESH_TOKEN` | 채널 소유자가 YouTube Analytics 읽기 권한과 오프라인 접근을 승인한 OAuth 클라이언트. 일별 채널 `views`. [Google 보고서 API](https://developers.google.com/youtube/analytics/reference/reports/query) |
| 인스타그램 | `SOCIAL_INSTAGRAM_ACCOUNT_ID`, `SOCIAL_INSTAGRAM_ACCESS_TOKEN` | Facebook Login 방식으로 연결된 프로페셔널 계정의 인사이트 조회 권한이 있는 토큰. 계정 `views`의 일별 합계. [Meta Insights](https://developers.facebook.com/docs/insights/overview/) |
| 틱톡 | `SOCIAL_TIKTOK_BUSINESS_ID`, `SOCIAL_TIKTOK_ACCESS_TOKEN` | TikTok for Business Accounts API에서 해당 계정 인사이트 읽기가 승인된 토큰. `business/get/`의 일별 `video_views`. [TikTok Accounts FAQ](https://business-api.tiktok.com/portal/docs/accounts-api-faqs/v1.3) |

1. `supabase/188_social_channel_views.sql`을 적용하고 `sync-social-views`를 `--no-verify-jwt`로 배포한다. 함수는 기존 운영 작업의 `ADMIN_AI_CRON_SECRET`을 확인한다.
2. 기존 130번 운영 작업에 쓰는 Vault 값 `admin_ai_project_url`, `admin_ai_cron_secret`이 설정된 상태에서 `supabase/188b_social_view_schedule.sql`을 적용한다. 등록한 작업은 매일 04:20 KST에 채널별 최근 30개 마감일을 다시 조회한다. 첫 실행이 바로 필요하면 같은 예약 작업의 HTTP 호출을 한 번 실행한다.
3. 새 집계 함수를 사용하는 어드민과 `traffic-advisor`를 함께 배포한다. 동기화 후 표의 집계 날짜와 조회수를 각 플랫폼의 동일한 날짜 보고서와 대조한다. 연결이 만료되면 서버의 해당 채널 토큰을 갱신한다.
