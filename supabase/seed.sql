insert into defect_types(code, category, name_ko) values
 ('packaging.seal','packaging','실링 불량'),
 ('packaging.print','packaging','인쇄 불량'),
 ('packaging.label','packaging','라벨 누락/오부착'),
 ('packaging.ocr','packaging','날짜·로트 인쇄 오류'),
 ('packaging.dent','packaging','찌그러짐/파손'),
 ('packaging.crack','packaging','미세 균열'),
 ('foreign.metal','foreign','이물-금속'),
 ('foreign.nonmetal','foreign','이물-비금속'),
 ('foreign.hair','foreign','이물-모발'),
 ('foreign.insect','foreign','이물-곤충'),
 ('foreign.other','foreign','이물-기타'),
 ('process.fallen','process','전도/이탈'),
 ('process.missing','process','누락'),
 ('other','other','기타(미매핑)')
on conflict (code) do update set category = excluded.category, name_ko = excluded.name_ko;
