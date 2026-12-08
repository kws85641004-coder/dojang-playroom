# 스펙쌓기 Render 설정

스펙쌓기 기능은 코치 PIN으로 보호됩니다. 아이들 명단과 기록은 브라우저가 아니라 Node 서버가 Google Sheets API로 읽고 씁니다. 서비스 계정 키는 GitHub 저장소에 올리지 않습니다.

## 1. Google 서비스 계정 준비

Google Cloud 프로젝트에서 Google Sheets API를 사용 설정하고 서비스 계정을 만듭니다. 서비스 계정의 이메일 주소를 복사해 출석부 스프레드시트의 **공유**에 추가하고 **편집자**로 지정합니다. 앱은 명단을 읽고 같은 파일에 `스펙쌓기` 탭을 만들어 기록을 저장하므로 편집 권한이 필요합니다. 서비스 계정에는 프로젝트 전체 역할을 주지 말고, 이 스프레드시트에만 공유 권한을 주세요.

서비스 계정 키(JSON)를 만들었다면 안전한 곳에 내려받아 두고, GitHub에 커밋하거나 앱 코드에 넣지 마세요. 같은 스프레드시트에 편집자로 공유하면 권한은 개별 탭이 아니라 파일 전체에 적용됩니다. 기존 출석부를 보호하려면 필요에 따라 출석부 탭/범위를 보호하거나 기록 저장용 별도 스프레드시트를 사용해야 합니다.

## 2. Render에서 비밀 파일 및 환경 변수 추가

Render Dashboard에서 웹 서비스의 **Environment** 설정을 엽니다. **Secret Files**에 서비스 계정 JSON 전체를 비밀 파일로 등록하고 파일 이름을 `dojang-spec-service-account.json`으로 지정합니다. 그 경로는 `/etc/secrets/dojang-spec-service-account.json`입니다.

다음 환경 변수도 추가합니다. 스프레드시트 ID는 공유 URL에서 `/d/`와 `/edit` 사이의 값입니다. `SPEC_ADMIN_PIN`은 코치만 아는 충분히 추측하기 어려운 PIN으로 직접 정합니다.

```text
SPEC_SPREADSHEET_ID=스프레드시트_ID
SPEC_ADMIN_PIN=직접_정한_코치_PIN
GOOGLE_SERVICE_ACCOUNT_FILE=/etc/secrets/dojang-spec-service-account.json
```

저장 후 서비스를 재배포합니다. 설정이 끝나면 홈 → 코치 도구함 → 스펙쌓기에서 PIN을 입력합니다. PIN은 해당 브라우저 탭/세션이 유지되는 동안만 보관됩니다.

## 보안 유의사항

서비스 계정 키를 채팅, GitHub, 브라우저 JavaScript에 붙여 넣지 마세요. Render의 Secret Files에만 보관합니다. PIN을 잊으면 Render에서 `SPEC_ADMIN_PIN`을 새 값으로 바꾸면 됩니다. `스펙쌓기` 기록은 별도 새 탭에 저장되며 출석부 월별 탭을 수정하지 않습니다.
