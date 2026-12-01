import type { Templates } from './reportBuilderTypes'
import { speechTherapistTemplates } from './templates/speechTherapist'
import { psychologistTemplates } from './templates/psychologist'
import { abaSpecialistTemplates } from './templates/abaSpecialist'
import { defectologistTemplates } from './templates/defectologist'
import { otSpecialistTemplates } from './templates/otSpecialist'

export const TEMPLATES: Templates = {
  speech_therapist: speechTherapistTemplates,
  psychologist: psychologistTemplates,
  aba_specialist: abaSpecialistTemplates,
  defectologist: defectologistTemplates,
  ot_specialist: otSpecialistTemplates,
}
