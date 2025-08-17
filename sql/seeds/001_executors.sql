-- Sample executors
INSERT INTO executors (tg_user_id, name, skills, locations, is_active)
VALUES
  (111111111, 'Иван Электрик', ARRAY['электрика']::text[], ARRAY['Москва']::text[], TRUE)
ON CONFLICT (tg_user_id) DO NOTHING;

INSERT INTO executors (tg_user_id, name, skills, locations, is_active)
VALUES
  (222222222, 'Пётр Сантехник', ARRAY['сантехника']::text[], ARRAY['Москва','МО']::text[], TRUE)
ON CONFLICT (tg_user_id) DO NOTHING;


