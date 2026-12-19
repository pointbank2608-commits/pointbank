# SNS별 조회수 동기화

어드민의 **SNS별 유입** 표와 AI 마케팅 피드백은 두 가지 방문률을 구분한다.

- **전체 방문률**은 선택 기간의 전체 랜딩 방문 브라우저 수를 표에 표시된 SNS 조회수로 나눈 값이다. 두 지표의 집계 기간은 다를 수 있다.
- **동일 기간 방문률**은 플랫폼 기준으로 방문과 조회수가 모두 온전히 집계된 날만 사용한다. 제외 인원은 전체 방문자 수에서 해당 날짜의 방문자 수를 뺀 값이다. 예를 들어 56명과 13,883회면 전체 0.40%이고, 비교 가능한 9일이 3명과 13,454회면 동일 기간 0.02%에 53명 제외다.

각 비율은 분모가 없거나 0이면 —로 표시한다. 조회수에는 반복 시청이 포함되며 개별 시청자의 클릭 여부는 알 수 없다. 게시물 전용 링크 등록은 기존 발행 절차를 따른다.

## 운영 연결

아래 값은 해당 수업뚝딱 계정의 **Supabase Edge Function Secrets**에 설정한다. 브라우저 환경변수에는 넣지 않는다.

| 채널 | 서버 설정 | 조회 자료 |
| --- | --- | --- |
| 유튜브 | `SOCIAL_YOUTUBE_CHANNEL_ID`, `SOCIAL_GOOGLE_CLIENT_ID`, `SOCIAL_GOOGLE_CLIENT_SECRET`, `SOCIAL_YOUTUBE_REFRESH_TOKEN` | 채널 소유자가 YouTube Analytics 읽기 권한과 오프라인 접근을 승인한 OAuth 클라이언트. 일별 채널 `views`. [Google 보고서 API](https://developers.google.com/youtube/analytics/reference/reports/query) |
| 인스타그램 | `SOCIAL_INSTAGRAM_ENGLISH_ACCOUNT_ID`, `SOCIAL_INSTAGRAM_ENGLISH_ACCESS_TOKEN` | Facebook Login 방식으로 연결된 프로페셔널 계정의 인사이트 조회 권한이 있는 토큰. 계정 `views`의 일별 합계. [Meta Insights](https://developers.facebook.com/docs/insights/overview/) |
| 틱톡 | `SOCIAL_TIKTOK_BUSINESS_ID`, `SOCIAL_TIKTOK_ACCESS_TOKEN` | TikTok for Business Accounts API에서 해당 계정 인사이트 읽기가 승인된 토큰. `business/get/`의 일별 `video_views`. [TikTok Accounts FAQ](https://business-api.tiktok.com/portal/docs/accounts-api-faqs/v1.3) |

1. `supabase/188_social_channel_views.sql`을 적용하고 `sync-social-views`를 `--no-verify-jwt`로 배포한다. 함수는 기존 운영 작업의 `ADMIN_AI_CRON_SECRET`을 확인한다.
2. 기존 130번 운영 작업에 쓰는 Vault 값 `admin_ai_project_url`, `admin_ai_cron_secret`이 설정된 상태에서 `supabase/188b_social_view_schedule.sql`을 적용한다. 등록한 작업은 매일 04:20 KST에 채널별 최근 30개 마감일을 다시 조회한다. 첫 실행이 바로 필요하면 같은 예약 작업의 HTTP 호출을 한 번 실행한다.
3. 새 집계 함수를 사용하는 어드민과 `traffic-advisor`를 함께 배포한다. 동기화 후 표의 집계 날짜와 조회수를 각 플랫폼의 동일한 날짜 보고서와 대조한다. 연결이 만료되면 서버의 해당 채널 토큰을 갱신한다.

## 2026-12-14 계정 전환

188번 이후 `202_instagram_insights_account.sql`을 한 번 적용하고 최신 sync-social-views를 배포한다. 기존 조회수는 legacy:classddak 키로 보존한다. 새 Instagram 조회수는 Meta에서 확인한 숫자 계정 ID로 격리한다. 방문과 가입은 채널 공통이며 계정별 성과로 단정하지 않는다. 게시물 전용 링크에는 기존 ID와 겹치지 않는 새 ID를 쓴다.

1. 새 프로페셔널 계정 @classddak_english에 수업뚝딱 Facebook 페이지를 연결하고 해당 페이지를 관리하는 계정으로 기존 Meta 앱에서 새로 승인한다. [Meta 시작 안내](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/get-started/)와 [인사이트 권한](https://developers.facebook.com/documentation/instagram-platform/insights)을 참고한다.
2. 공식 Graph API Explorer에서 Facebook 사용자 토큰으로 `GET me/accounts?fields=id,name,instagram_business_account{id,username}`을 조회한다. username이 classddak_english인 안쪽 객체의 id를 사용한다. 페이지 ID나 광고 계정 ID를 넣지 않는다. 페이지 목록은 pages_show_list, 인사이트 조회는 instagram_basic, instagram_manage_insights, pages_read_engagement를 확인한다. 추가 권한을 임의로 부여하지 않는다.
3. 운영 프로젝트의 Edge Function Secrets에 표의 새 이름 두 개로 ID와 유효한 새 Facebook 사용자 액세스 토큰을 저장한다. 운영용은 공식 장기 토큰 절차를 따르고 만료 전 교체한다. 이전 토큰을 복사하거나 채팅·문서에 붙이지 않는다. 새 설정이 모두 없으면 호출하지 않는다.
4. 매일 04:20 KST에 ID와 핸들 일치를 확인하고 최근 30일 중 2026-12-10 태평양시간 이후 마감된 일자만 수집한다. 가입 전·자료 누락일의 조회수는 추정하지 않는다. 새 계정 전환 후 첫 실행은 관리자가 기존 예약 작업 호출로 검증할 수 있다.
5. 운영 알림은 관리자 유입·이용 현황과 함수 오류 로그에서 확인한다. 인증·차단·반복 오류는 최소 48시간, 한도 오류는 최소 24시간과 Meta 제한 중 긴 시간을 따른다. 다른 Instagram 연동은 별도로 중단 여부를 확인한다. 권한 복구와 운영자 승인 후 관리자만 해당 계정의 social_channel_view_sync.issue 보류 사유를 해제한다. 다른 숫자 ID로 바꾸려면 별도 계정 전환 절차가 필요하다.
