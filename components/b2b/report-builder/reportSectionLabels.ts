import { Lang } from '@/components/b2b/report-builder/reportBuilderTypes'

// All section label translations
export const SECTION_LABELS: Record<string, Record<Lang, string>> = {
  // Speech therapist
  speech_sounds: { ru: 'Речевые звуки', en: 'Speech sounds', ky: 'Сүйлөө үндөрү' },
  articulation: {
    ru: 'Артикуляционные упражнения',
    en: 'Articulation exercises',
    ky: 'Артикуляция көнүгүүлөрү',
  },
  phonemic: { ru: 'Фонематический слух', en: 'Phonemic hearing', ky: 'Фонемалык угуу' },
  communication: { ru: 'Коммуникация', en: 'Communication', ky: 'Байланыш' },
  attention: {
    ru: 'Внимание и вовлечённость',
    en: 'Attention & engagement',
    ky: 'Дикат жана катышуу',
  },
  home_practice: { ru: 'Домашние занятия', en: 'Home practice', ky: 'Үй тапшырмалары' },
  general_progress: { ru: 'Общий прогресс', en: 'General progress', ky: 'Жалпы жетишкендик' },
  // Psychologist
  emotional_state: {
    ru: 'Эмоциональное состояние',
    en: 'Emotional state',
    ky: 'Эмоционалдык абал',
  },
  anxiety_level: { ru: 'Тревожность', en: 'Anxiety level', ky: 'Тынчсыздануу деңгээли' },
  self_regulation: { ru: 'Саморегуляция', en: 'Self-regulation', ky: 'Өзүн-өзү жөнгө салуу' },
  social_skills: { ru: 'Социальные навыки', en: 'Social skills', ky: 'Социалдык көндүмдөр' },
  cognitive: { ru: 'Когнитивные функции', en: 'Cognitive functions', ky: 'Когнитивдик функциялар' },
  // ABA
  target_behaviors: {
    ru: 'Целевое поведение',
    en: 'Target behaviors',
    ky: 'Максаттуу жүрүм-турум',
  },
  skill_acquisition: {
    ru: 'Освоение навыков',
    en: 'Skill acquisition',
    ky: 'Көндүмдөрдү өздөштүрүү',
  },
  prompt_dependency: {
    ru: 'Зависимость от подсказок',
    en: 'Prompt dependency',
    ky: 'Жардам боюнча көзкарандылык',
  },
  generalization: {
    ru: 'Генерализация навыков',
    en: 'Skill generalization',
    ky: 'Көндүмдөрдү жалпылоо',
  },
  // Defectologist
  cognitive_dev: {
    ru: 'Когнитивное развитие',
    en: 'Cognitive development',
    ky: 'Когнитивдик өнүгүү',
  },
  fine_motor: { ru: 'Мелкая моторика', en: 'Fine motor skills', ky: 'Майда моторика' },
  perception: {
    ru: 'Восприятие и мышление',
    en: 'Perception & thinking',
    ky: 'Кабыл алуу жана ой жүгүртүү',
  },
  learning_activity: { ru: 'Учебная деятельность', en: 'Learning activity', ky: 'Окуу иш-аракети' },
  // OT
  sensory: { ru: 'Сенсорная интеграция', en: 'Sensory integration', ky: 'Сенсордук интеграция' },
  gross_motor: { ru: 'Крупная моторика', en: 'Gross motor skills', ky: 'Ири моторика' },
  fine_motor_ot: { ru: 'Мелкая моторика', en: 'Fine motor skills', ky: 'Майда моторика' },
  daily_living: {
    ru: 'Навыки самообслуживания',
    en: 'Daily living skills',
    ky: 'Өзүнө кам көрүү көндүмдөрү',
  },
  coordination: {
    ru: 'Координация и баланс',
    en: 'Coordination & balance',
    ky: 'Координация жана тең салмак',
  },
}
