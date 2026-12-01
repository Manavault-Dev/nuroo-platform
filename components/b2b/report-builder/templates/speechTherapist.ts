import type { Lang, Section } from '../reportBuilderTypes'

export const speechTherapistTemplates: Record<Lang, Section[]> = {
  ru: [
    {
      id: 'speech_sounds',
      options: [
        'Улучшилось произношение выбранных звуков',
        'Начал воспроизводить звук с поддержкой',
        'Требуется продолжение практики',
        'Пока значительных изменений нет',
      ],
    },
    {
      id: 'articulation',
      options: [
        'Выполняет упражнения самостоятельно',
        'Выполняет упражнения с поддержкой',
        'Нужны напоминания во время занятия',
        'Испытывает затруднения с упражнениями',
      ],
    },
    {
      id: 'phonemic',
      options: [
        'Различает звуки на слух хорошо',
        'Различает с помощью педагога',
        'Требуется дополнительная работа над слухом',
      ],
    },
    {
      id: 'communication',
      options: [
        'Активно инициирует общение',
        'Отвечает на вопросы уверенно',
        'Общается при поддержке специалиста',
        'Над коммуникацией продолжаем работать',
      ],
    },
    {
      id: 'attention',
      options: [
        'Удерживает внимание на протяжении всего занятия',
        'Внимание частично рассеивается — это нормально для возраста',
        'Требуется частая смена активностей',
        'Хорошо реагирует на игровые задания',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Домашние задания выполнялись регулярно',
        'Домашние задания выполнялись иногда',
        'Домашние задания пока не выполнялись стабильно',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Заметен явный прогресс за период',
        'Прогресс есть, идём в правильном направлении',
        'Период адаптации — прогресс появится позже',
        'Требуется интенсификация занятий',
      ],
    },
  ],
  en: [
    {
      id: 'speech_sounds',
      options: [
        'Improved pronunciation of selected sounds',
        'Started producing sound with support',
        'Needs continued practice',
        'No major change yet',
      ],
    },
    {
      id: 'articulation',
      options: [
        'Performs independently',
        'Performs with support',
        'Needs reminders during session',
        'Finds exercises difficult',
      ],
    },
    {
      id: 'phonemic',
      options: [
        'Distinguishes sounds well',
        'Distinguishes with therapist guidance',
        'Needs more work on phonemic hearing',
      ],
    },
    {
      id: 'communication',
      options: [
        'Actively initiates communication',
        'Answers questions confidently',
        'Communicates with specialist support',
        'Communication is an ongoing focus area',
      ],
    },
    {
      id: 'attention',
      options: [
        'Maintains focus throughout the session',
        'Attention drifts occasionally — normal for age',
        'Needs frequent activity changes',
        'Responds well to play-based tasks',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Completed home practice regularly',
        'Completed home practice sometimes',
        'Home practice not yet consistent',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Clear progress observed this period',
        'Making progress, heading in the right direction',
        'Adjustment period — progress will come',
        'Sessions should be intensified',
      ],
    },
  ],
  ky: [
    {
      id: 'speech_sounds',
      options: [
        'Тандалган үндөрдүн айтылышы жакшырды',
        'Колдоо менен үн чыгарып баштады',
        'Машыгуусун улантуу керек',
        'Азырынча олуттуу өзгөрүүлөр жок',
      ],
    },
    {
      id: 'articulation',
      options: [
        'Өз алдынча аткарат',
        'Колдоо менен аткарат',
        'Сабак учурунда эскертүүлөр керек',
        'Көнүгүүлөрдү жасоо кыйын',
      ],
    },
    {
      id: 'phonemic',
      options: [
        'Үндөрдү жакшы ажыратат',
        'Мугалимдин жардамы менен ажыратат',
        'Фонемалык угууну өнүктүрүү керек',
      ],
    },
    {
      id: 'communication',
      options: [
        'Активдүү байланышты баштайт',
        'Суроолорго ишенимдүү жооп берет',
        'Адистин колдоосу менен сүйлөшөт',
        'Байланышты өнүктүрүүдө иш улантылат',
      ],
    },
    {
      id: 'attention',
      options: [
        'Сабак боюнча концентрациясын кармайт',
        'Көңүл бурулат — жаш үчүн нормалдуу',
        'Активдүүлүктү тез-тез алмаштыруу керек',
        'Оюн тапшырмаларына жакшы жооп берет',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Үй тапшырмалары үзгүлтүксүз аткарылды',
        'Үй тапшырмалары кээде аткарылды',
        'Үй тапшырмалары азырынча туруктуу эмес',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Мезгил ичинде ачык прогресс байкалды',
        'Прогресс бар, туура багытта баратабыз',
        'Адаптация мезгили — прогресс кийинчерээк болот',
        'Сабактарды жандандыруу керек',
      ],
    },
  ],
}
