export type CompanyStatus = "Nieuw" | "Gemaild" | "Reactie" | "Gesprek" | "Offerte" | "Klant";

export type Company = {
  id: string;
  owner_id: string;
  name: string;
  city: string;
  sector: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  vacancies: string;
  priority: "A" | "B" | "C";
  status: CompanyStatus;
  last_action: string | null;
  follow_up: string | null;
  notes: string;
  created_at?: string;
};
