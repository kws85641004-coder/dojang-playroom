# 월요일 셔틀런 기본 프로토콜

이 앱의 기본값은 **20m 일반 비프테스트 8.0km/h 시작형**이다. 1단계는 8.0km/h로 7개 편도 구간, 2단계는 9.0km/h로 8개, 3단계는 9.5km/h로 8개를 진행한다. 이후는 표에 정해진 구간 수를 마치면 속도가 0.5km/h씩 올라간다. 단계는 대략 1분이지만 정해진 편도 구간 수를 기준으로 전환한다. [1]

20m 한 번 이동이 1구간이며, 갔다 돌아오는 완전 왕복은 2구간이다. 앱의 수치는 신호가 제시한 횟수이지 아이가 실제로 선을 통과했는지 센서로 확인한 기록이 아니다. 거리나 배속을 변경하면 수업용 변형이고 공식 PAPS 또는 체력 등급을 계산하지 않는다.

구간 간격은 `거리(m) × 3.6 ÷ 단계 속도(km/h) ÷ 배속` 초로 계산한다. 각 단계의 원본 표는 아래 출처에서 확인할 수 있으며, 화면에서도 출처와 단계별 표를 열 수 있다.

Léger 등의 1988년 원 연구는 20m, 8.5km/h 시작, 분당 0.5km/h 증가를 설명한다. [2] 재활 평가 데이터베이스도 이 8.5 시작형을 소개한다. [3] 이를 8.0 시작형의 첫 단계에 임의로 합치지 않았다. 여러 출발 속도와 15m 변형이 존재하므로 사용한 버전을 명시한다.

8.0 시작형의 1단계→2단계 증가가 1.0km/h이고 이후가 0.5km/h인 이유와 Eurofit·영국·호주 계열의 차이는 버전 안내에서 확인했다. [4]

## References
[1]: https://www.topendsports.com/testing/beep-table.htm "Beep Test Calculations: level speeds and shuttle counts"
[2]: https://pubmed.ncbi.nlm.nih.gov/3184250/ "Léger et al. 1988: The multistage 20 metre shuttle run test for aerobic fitness"
[3]: https://www.sralab.org/rehabilitation-measures/20-meter-shuttle-run "Shirley Ryan AbilityLab: 20 Meter Shuttle Run"
[4]: https://www.topendsports.com/testing/beep-variations.htm "Versions of the Beep Test: 8.0 and 8.5 km/h starting protocols"
