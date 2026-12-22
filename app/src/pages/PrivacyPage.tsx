import { Link } from 'react-router-dom';
import BrandLogo from '../components/BrandLogo';

/** 개인정보처리방침 — TermsPage.tsx와 같은 이유로 비로그인 라우트에 둔다. */
export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background text-on-background antialiased">
      <header className="border-b border-outline-variant/40">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-2.5 px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandLogo className="h-9 w-auto" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-12">
        <h1 className="mb-2 font-headline-lg-mobile text-headline-lg-mobile text-on-surface">개인정보처리방침</h1>
        <p className="mb-10 font-caption text-caption text-on-surface-variant">개정일: 2026년 12월 21일</p>

        <div className="space-y-8 font-body-md text-body-md leading-7 text-on-surface">
          <section>
            <p>
              플럭스미디어(이하 "회사")는 「개인정보 보호법」 등 관계 법령을 준수하며, 수업뚝딱 서비스(이하 "서비스")
              이용자의 개인정보를 안전하게 보호하기 위해 다음과 같이 개인정보처리방침을 수립·공개합니다.
            </p>
          </section>

          <section>
            <h2 className="mb-2 font-title-md text-title-md text-on-surface">1. 수집하는 개인정보 항목 및 수집 방법</h2>
            <div className="space-y-3">
              <div>
                <p className="font-bold">가. 선생님(회원) 계정</p>
                <p>필수: 이메일 주소, 비밀번호(암호화 저장), 학원(기관)명. 신규 가입 시 계정 문의 응대와 추천 혜택 중복 확인을 위해 휴대폰 번호를 수집해 탈퇴 시까지 보관합니다.</p>
                <p>선택: 이벤트·혜택 문자 수신 여부, 선택 일시 및 안내문 버전을 기록합니다. 동의한 경우에만 휴대폰 번호로 수업뚝딱의 광고성 문자를 보냅니다. 동의하지 않아도 가입·이용할 수 있으며, 설정에서 철회하면 광고성 문자에 번호를 사용하는 것을 중단합니다.</p>
                <p>결제 시(유료 플랜): 결제수단 정보는 회사가 직접 저장하지 않으며, 전자지급결제대행사가 암호화하여 보관합니다.</p>
              </div>
              <div>
                <p className="font-bold">나. 학생 정보 (선생님이 직접 등록)</p>
                <p>이름, 소속 반, 포인트·출석·숙제 기록 등 수업 운영에 필요한 정보. 학생 개인정보의 서비스 등록·관리는 선생님(회원)의 책임 하에 이루어집니다.</p>
              </div>
              <div>
                <p className="font-bold">다. 학생 로그인용 전화번호</p>
                <p>
                  학생이 학생용 페이지에 로그인하도록 선생님(회원)이 등록하는 학생 또는 보호자 전화번호와 동의 일시. 전화번호는 암호화하여 저장하며,
                  로그인 확인 외의 목적(광고·마케팅 등)으로 쓰지 않습니다. 만 14세 미만 학생의 경우 보호자(법정대리인)의 동의를 받은 뒤
                  등록하는 것은 선생님(회원)의 책임이며, 서비스는 동의 확인 여부와 시각을 기록합니다.
                </p>
              </div>
              <div>
                <p className="font-bold">라. 학생 녹음 (보호자 동의가 있는 경우에만)</p>
                <p>
                  학생이 개별수업에서 따라 말하거나 부른 음성 녹음. 원장(회원)이 보호자의 동의를 받아 해당 학생의 "녹음 보관·학부모 공유" 설정을 켠 경우에만 서버에
                  저장하며, 저장일로부터 90일이 지나면 삭제합니다. 동의를 철회(설정 끄기)하면 보관 중인 녹음과 공유 링크를 즉시 삭제합니다.
                  선생님이 학부모에게 보내는 공유 링크는 무작위 주소이며 기본 30일 뒤 만료되고, 선생님이 언제든 닫을 수 있습니다. 링크에는 학원 이름·수업 이름·
                  (선택한 경우) 학생 이름과 녹음만 표시됩니다. 음성 녹음은 발음 평가나 광고 등 다른 목적으로 쓰지 않습니다.
                </p>
              </div>
              <div>
                <p className="font-bold">마. 수업 중 대화 기록 (선생님과 학생 사이)</p>
                <p>
                  학생이 개별수업·온라인 숙제 중 선생님과 주고받는 짧은 메시지(빠른 문장 또는 200자 이내 글). 반 설정에서 선생님(회원)이 채팅을 켠
                  경우에만 사용할 수 있으며, 학생끼리는 대화할 수 없습니다. 메시지는 저장일로부터 30일이 지나면 자동으로 삭제합니다. 선생님이 반 전체에
                  띄우는 공지(120자 이내)는 반마다 마지막 하나만 남고 정한 시간이 지나면 보이지 않습니다. 대화 내용은 수업 진행 외의 목적으로 쓰지 않습니다.
                </p>
              </div>
              <div>
                <p className="font-bold">바. 자동 수집 정보</p>
                <p>서비스 이용 과정에서 접속 로그, 쿠키, 접속 IP, 이용 기기 정보가 자동으로 생성되어 수집될 수 있습니다.</p>
              </div>
              <div>
                <p className="font-bold">사. 학부모 페이지 및 소통 알림</p>
                <p>
                  선생님(회원)이 동의를 받고 등록한 학부모 성함과 전화번호를 암호화해 저장합니다. 학부모 페이지에 연결한 기기의 연결 정보와
                  알림 확인 시각과 선생님이 발행한 학생 피드백을 저장합니다. 등록된 성함과 전화번호로 로그인하며,
                  잘못된 로그인 횟수와 시각을 일시적으로 기록합니다. 휴대폰 푸시를 켜면 브라우저가 발급한
                  알림 수신 주소와 암호화 키를 저장하고, 반에서 켠 숙제 발행·시작·완료·미완료, 출석·하원, 피드백 소식을 보냅니다.
                  문의 기능을 이용하면 자녀별 문의 내용과 담당 선생님의 답변을 저장합니다. 문의가 오면 담당 선생님에게, 답변이 오면 해당 자녀의 학부모에게 수신을 켠 기기로 알립니다.
                  알림 문구에는 학생 이름이나 숙제 제목을 넣지 않습니다. 푸시를 끄거나 기기 연결을 해제하면 해당 푸시 등록을 삭제합니다.
                  기기 연결은 180일 뒤 만료됩니다.
                </p>
              </div>
              <div>
                <p className="font-bold">랜딩페이지와 회원 서비스 이용 통계</p>
                <p>브라우저에 임의 식별자를 저장해 방문과 게임 체험 여부, 유입 경로의 종류, 화면을 이용한 시간을 집계합니다.
                  체험 후 가입과 첫 게임 저장 여부를 연결하며, 원장·선생님의 이용은 계정 단위로 집계합니다.
                  방문 통계 전용 기록은 90일이 지나면 일일 정리 시 삭제합니다.</p>
              </div>
              <div>
                <p className="font-bold">친구 선생님 추천</p>
                <p>추천 링크 방문은 추천 코드와 브라우저의 임의 식별자로 집계하며, 방문 기록은 90일 후 정리합니다.
                  추천 코드를 사용해 가입하면 가입 계정과 학원, 첫 게임 저장 여부, 첫 구독 결제·취소 및 적립 내역을 연결합니다.
                  중복 혜택 확인에 가입 시 입력한 휴대폰 번호를 사용합니다. 추천한 선생님에게는 가입자 수와 적립 실적만 표시하며 가입자의 연락처는 제공하지 않습니다.</p>
              </div>
              <p>수집 방법: 회원가입·서비스 이용 과정에서 이용자가 직접 입력하거나, 서비스 이용 중 자동으로 생성되어 수집됩니다.</p>
            </div>
          </section>

          <section>
            <h2 className="mb-2 font-title-md text-title-md text-on-surface">2. 개인정보의 수집 및 이용 목적</h2>
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>회원 가입 의사 확인, 본인 확인, 계정 관리</li>
              <li>서비스(포인트 통장, 출석부, 숙제 캘린더, 단어장, 수업 게임 등) 제공 및 운영</li>
              <li>학생용 페이지 로그인 확인(등록된 전화번호)</li>
              <li>연결된 자녀의 숙제 현황 확인 및 보호자가 선택한 숙제 푸시 전달</li>
              <li>학생 녹음 보관 및 학부모 공유(보호자 동의 시)</li>
              <li>수업 중 선생님과 학생 사이 대화·반 공지 전달(30일 보관)</li>
              <li>유료 플랜 이용 시 요금 산정·청구·결제 및 환불 처리</li>
              <li>추천 실적 분석, 체험 기간 연장, 적립금 지급·사용·취소 및 중복 혜택 방지</li>
              <li>공지사항 전달, 문의 응대, 서비스 개선을 위한 통계 분석</li>
              <li>선택 동의한 선생님에게 수업뚝딱 이벤트·혜택 문자 발송</li>
            </ol>
          </section>

          <section>
            <h2 className="mb-2 font-title-md text-title-md text-on-surface">3. 개인정보의 보유 및 이용 기간</h2>
            <p>
              회사는 원칙적으로 개인정보 수집·이용 목적이 달성되거나 회원 탈퇴 시 해당 정보를 지체 없이 파기합니다.
              다만 관계 법령에 따라 보존할 필요가 있는 경우 아래와 같이 보관합니다.
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>계약 또는 청약철회 등에 관한 기록: 5년 (전자상거래 등에서의 소비자보호에 관한 법률)</li>
              <li>대금결제 및 재화 등의 공급에 관한 기록: 5년 (전자상거래 등에서의 소비자보호에 관한 법률)</li>
              <li>소비자의 불만 또는 분쟁처리에 관한 기록: 3년 (전자상거래 등에서의 소비자보호에 관한 법률)</li>
              <li>웹사이트 방문 기록(로그): 3개월 (통신비밀보호법)</li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 font-title-md text-title-md text-on-surface">4. 개인정보 처리의 위탁</h2>
            <p>회사는 원활한 서비스 제공을 위해 아래와 같이 개인정보 처리 업무를 위탁하고 있습니다.</p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-outline-variant/60 text-on-surface-variant">
                    <th className="py-2 pr-4 font-label-md text-label-md">수탁업체</th>
                    <th className="py-2 pr-4 font-label-md text-label-md">위탁업무</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-outline-variant/30">
                    <td className="py-2 pr-4">아이원 네트웍스</td>
                    <td className="py-2 pr-4">문자메시지(SMS) 발송</td>
                  </tr>
                  <tr className="border-b border-outline-variant/30">
                    <td className="py-2 pr-4">엠엔와이즈 (카카오 알림톡)</td>
                    <td className="py-2 pr-4">카카오 알림톡 자동 메시지 발송</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4">포트원(주), NHN 한국사이버결제(KCP)</td>
                    <td className="py-2 pr-4">유료 플랜 결제 및 정기결제 처리 대행</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-on-surface-variant">
              회사는 위탁계약 시 개인정보 보호를 위한 법적 사항을 명확히 규정하고, 수탁자가 개인정보를 안전하게 처리하는지
              감독합니다. 위탁 업체가 추가·변경되는 경우 이 방침을 통해 공지합니다.
            </p>
          </section>

          <section>
            <h2 className="mb-2 font-title-md text-title-md text-on-surface">5. 개인정보의 제3자 제공</h2>
            <p>
              회사는 이용자의 개인정보를 원칙적으로 외부에 제공하지 않습니다. 다만 이용자가 사전에 동의한 경우, 또는
              법령의 규정에 의거하거나 수사 목적으로 법령에 정해진 절차와 방법에 따라 수사기관의 요구가 있는 경우는
              예외로 합니다.
            </p>
          </section>

          <section>
            <h2 className="mb-2 font-title-md text-title-md text-on-surface">6. 이용자 및 법정대리인의 권리와 행사 방법</h2>
            <p>
              이용자는 언제든지 등록되어 있는 자신(또는 관리 중인 학생)의 개인정보를 조회·수정하거나 삭제(회원 탈퇴)를
              요청할 수 있습니다. 서비스 내 설정 화면 또는 아래 문의처를 통해 요청해 주시면 지체 없이 조치합니다.
            </p>
          </section>

          <section>
            <h2 className="mb-2 font-title-md text-title-md text-on-surface">7. 개인정보의 안전성 확보 조치</h2>
            <p>
              회사는 개인정보를 암호화하여 저장·관리하고, 접근 권한을 최소한의 인원으로 제한하며, 데이터베이스 접근 통제
              등 기술적·관리적 보호조치를 취하고 있습니다.
            </p>
          </section>

          <section>
            <h2 className="mb-2 font-title-md text-title-md text-on-surface">8. 개인정보 보호책임자</h2>
            <p>성명: 이동희 (대표)</p>
            <p>연락처: 010-7979-3621 | 이메일: fluxmedia20@naver.com</p>
            <p>
              이용자는 서비스 이용 중 발생한 모든 개인정보 관련 문의를 위 개인정보 보호책임자에게 문의할 수 있으며, 회사는
              신속하고 성실하게 답변하겠습니다.
            </p>
          </section>

          <section>
            <h2 className="mb-2 font-title-md text-title-md text-on-surface">9. 개인정보처리방침의 변경</h2>
            <p>
              이 방침은 법령·정책 또는 서비스 변경에 따라 개정될 수 있으며, 변경 시 서비스 내 공지를 통해 고지합니다.
            </p>
          </section>

          <section className="rounded-xl bg-surface-container-lowest p-5">
            <h2 className="mb-2 font-title-md text-title-md text-on-surface">사업자 정보</h2>
            <div className="space-y-1 text-on-surface-variant">
              <p>상호: 플럭스미디어 | 대표: 이동희</p>
              <p>사업자등록번호: 522-26-02380</p>
              <p>통신판매업신고: 2026-부천소사-0565</p>
              <p>사업장 주소: 경기도 부천시 소사구 소사로 257, 6층 C59호(태한빌딩)</p>
              <p>고객센터: 010-7979-3621 | 이메일: fluxmedia20@naver.com</p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
