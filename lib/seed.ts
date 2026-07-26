import type { CompanyStatus } from "./types";

export const seedCompanies = [
  ["Broekman Logistics","Rotterdam","Logistiek","Robbie Forman","R.Forman@broekmanlogistics.com","Customer Service, Terminal Planner, Finance","A","Gemaild"],
  ["Neele-Vat","Rotterdam","Logistiek","Recruitmentteam","werkenbij@neelevat.com","Customer Service, Expeditie, Secretarieel","A","Gemaild"],
  ["Samskip","Rotterdam","Logistiek","Recruitmentteam","career.management@samskip.com","Customer Service Coordinator","A","Gemaild"],
  ["RRP","Rotterdam","Technische dienstverlening","Recruitmentteam","recruitment@rrpweb.nl","Document Control, Project Support","A","Gemaild"],
  ["Alphatron Marine","Rotterdam","Maritiem","Recruitmentteam","recruitment@alphatronmarine.com","Logistics Assistant, Inside Sales","B","Gemaild"],
  ["Laurens","Rotterdam","Zorg","Recruitmentteam","recruitment@laurens.nl","Planner, Directiesecretaresse, HR Support","A","Gemaild"],
  ["Cabooter Group","Rotterdam","Logistiek","HR-team","hr@cabootergroup.com","Intermodaal Planner, Sales, Expeditie","A","Gemaild"],
  ["DGMR","Den Haag","Ingenieursbureau","HR-team","hrm@dgmr.nl","Finance Support, Projectondersteuning","B","Gemaild"],
  ["KLINGER Nederland","Rotterdam","Technische groothandel","Choy-Ling Karel","werken@klinger.nl","Technisch Commercieel Medewerker","A","Gemaild"],
  ["Verstegen Accountants","Dordrecht","Accountancy","Lynette van der Burg","lynette.van.der.burg@verstegenaccountants.nl","HR-specialist, Assistent-accountants","A","Gemaild"],
  ["Coney Minds","Rotterdam / Utrecht","Accountancy","Yuri van der Sman","yuri.vandersman@coneyminds.nl","Assistent-accountant, Controleleider","A","Nieuw"],
  ["Codarts Rotterdam","Rotterdam","Onderwijs","Recruitmentteam","recruitment@codarts.nl","Financieel medewerker","A","Nieuw"],
  ["KICK-ICT","Den Haag","IT-dienstverlening","Recruitmentteam","","Business Development, Accountmanager","B","Nieuw"],
  ["OOCL Netherlands","Rotterdam","Logistiek","HR-team","","Kennismaking","C","Nieuw"],
  ["Van Donge & De Roo","Rhoon","Logistiek","Recruitmentteam","","Operations, Customer Support","A","Nieuw"],
  ["Vital Accountants","Rotterdam","Accountancy","Office","","Te onderzoeken","B","Nieuw"],
  ["Alliance Group","Rotterdam / Utrecht","Zakelijke dienstverlening","Recruitmentteam","","Te onderzoeken","B","Nieuw"],
  ["R&D Accountants","Rotterdam","Accountancy","Recruitmentteam","","Te onderzoeken","B","Nieuw"],
  ["Pure State","Rotterdam","Zakelijke dienstverlening","Recruitmentteam","","Te onderzoeken","C","Nieuw"],
  ["AbmaDiepenhorst","Rotterdam","Accountancy","Recruitmentteam","","Te onderzoeken","B","Nieuw"],
].map((r, i) => ({
  name: r[0], city: r[1], sector: r[2], contact_name: r[3], contact_email: r[4],
  contact_phone: "", vacancies: r[5], priority: r[6] as "A"|"B"|"C",
  status: r[7] as CompanyStatus,
  last_action: i < 10 ? "2026-07-25" : null,
  follow_up: i < 10 ? "2026-07-30" : null,
  notes: i < 10 ? "Acquisitiemail verstuurd." : ""
}));
