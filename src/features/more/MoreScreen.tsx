import { useMemo, useState } from 'react'
import { CircleHelp, HelpCircle, Infinity as InfinityIcon } from 'lucide-react'
import { HomeHeader, Page } from '../../app/AppShell'
import { Card, EstimateNote, Row, RowGroup, SectionTitle, Sheet } from '../../components/ui'
import { Symbol3D } from '../../components/Symbol'
import { SERVICES_TEXT } from '../../data/services'
import { useActiveVehicle, useVehicleActivities } from '../../store/useAppStore'
import { formatDate, formatEur, formatRelative } from '../../lib/format'

const INFO_TOPICS: Record<string, { title: string; body: string }> = {
  insurance: {
    title: 'Versicherungen',
    body: `Die Kfz-Haftpflicht ist Pflicht, Teil- und Vollkasko freiwillig.

Faustregel: Vollkasko lohnt in den ersten vier bis fünf Jahren, danach meist Teilkasko. Ein Wechsel ist normalerweise zum 30. November zum Jahresende möglich; nach einer Beitragserhöhung oder einem Schaden gilt ein Sonderkündigungsrecht.

Was den Beitrag senkt: höhere Selbstbeteiligung, Werkstattbindung, Garagenstellplatz, geringe Jahresfahrleistung und ein guter Schadenfreiheitsrabatt.

Lege Deine Police unter Dokumente ab und trage das Ablaufdatum ein – dann erinnert Dich die App rechtzeitig.`,
  },
  tax: {
    title: 'Steuern & Abgaben',
    body: `Die Kfz-Steuer richtet sich bei Pkw nach Hubraum und CO₂-Ausstoß.

Grob: je 100 cm³ Hubraum 2,00 € (Benzin) bzw. 9,50 € (Diesel) pro Jahr, plus ein CO₂-Anteil für alles über 95 g/km. Reine Elektrofahrzeuge sind bis Ende 2030 von der Steuer befreit, wenn sie bis Ende 2025 zugelassen wurden.

Den exakten Betrag berechnet der Kfz-Steuer-Rechner des Zolls – der ist verbindlich, jede App-Schätzung nicht.`,
  },
  hu: {
    title: 'HU / AU-Termine',
    body: `Neuwagen müssen nach 36 Monaten zur ersten Hauptuntersuchung, danach alle 24 Monate. Die Abgasuntersuchung läuft heute im selben Termin mit.

Bei Überziehung: bis zwei Monate passiert meist nichts, ab zwei Monaten wird eine erweiterte Untersuchung fällig, ab vier Monaten drohen Bußgeld und Punkt.

Häufigste Mängel sind Beleuchtung, Bremsen, Reifen und Ölundichtigkeiten – eine kurze Sichtprüfung vorher spart die Nachprüfung.

Trage Dein HU-Datum in den Fahrzeugdaten ein, dann zeigt Dir die Startseite die Frist an.`,
  },
  recall: {
    title: 'Rückruf-Check',
    body: `Ob Dein Fahrzeug von einem Rückruf betroffen ist, prüfst Du über die Fahrgestellnummer.

Offizielle Stellen: das Kraftfahrt-Bundesamt (KBA) führt eine Rückrufdatenbank, zusätzlich hat fast jeder Hersteller eine VIN-Abfrage auf seiner Website.

Rückrufe sind für Dich kostenlos, auch bei älteren Fahrzeugen und unabhängig davon, wo Du das Auto gekauft hast.

Deine Fahrgestellnummer findest Du in den Fahrzeugdaten – dort kannst Du sie mit einem Tipp kopieren.`,
  },
  logbook: {
    title: 'Fahrtenbuch',
    body: `Ein Fahrtenbuch brauchst Du, wenn Du einen Dienstwagen privat nutzt und die 1-%-Regel vermeiden willst, oder wenn das Finanzamt es verlangt.

Pflichtangaben je Fahrt: Datum, Kilometerstand bei Start und Ziel, Reiseziel, Zweck und Geschäftspartner. Privatfahrten reichen mit Kilometerangabe.

Wichtig: Es muss zeitnah und unveränderbar geführt werden – lose Zettel oder eine nachträglich bearbeitete Tabelle erkennt das Finanzamt nicht an.

In dieser Version protokolliert MERAQ Deine Kilometerstände und Werkstattbesuche. Ein finanzamtstaugliches Fahrtenbuch ist bewusst nicht enthalten, weil es hohe formale Anforderungen hat.`,
  },
  privacy: {
    title: 'Datenschutz',
    body: `**Was gespeichert wird**
Fahrzeuge, Historie, Belege, Tankbuch, Orte und Unterhaltungen liegen nur in diesem Browser auf Deinem Gerät. MERAQ bekommt sie nicht. Es gibt kein Konto, keine Werbung und keine Auswertung Deiner Nutzung.

**Welche Dienste die App nutzt**
${SERVICES_TEXT}

**Woher die App kommt**
Die App liegt bei GitHub Pages. Beim Laden sieht GitHub Deine IP-Adresse.

**Löschen**
Einzelnes löschst Du direkt beim Eintrag, alles zusammen in den Einstellungen unter „Alles zurücksetzen“. Gespeicherte Sicherungsdateien löschst Du selbst. Was ein Dienst schon beantwortet hat, liegt bei ihm und nicht bei MERAQ.

**Verantwortlich und Kontakt**
Name, Anschrift und E-Mail stehen im Impressum auf meraq.app.`,
  },
  help: {
    title: 'Hilfe & Kontakt',
    body: `**Wie aktiviere ich den KI-Assistenten?**
Einstellungen öffnen, Anbieter wählen, Schlüssel eintragen, auf „Speichern & prüfen" tippen. Bei Google ist der Schlüssel kostenlos und ohne Kreditkarte zu bekommen; Anthropic kostet pro Anfrage, antwortet bei kniffligen Fragen aber besser. Der Schlüssel bleibt in beiden Fällen auf Deinem Gerät.

**Warum sehe ich Beispieldaten?**
Beim ersten Start ist ein Beispielfahrzeug hinterlegt, damit Du alles ausprobieren kannst. Unter „Mein Fahrzeug" legst Du Dein eigenes an und kannst das Beispiel löschen.

**Wo liegen meine Daten?**
Gespeichert sind sie nur in diesem Browser. Es gibt keinen MERAQ-Server und kein Konto. ${SERVICES_TEXT} Löschst Du die Browserdaten oder die App vom Homescreen samt Daten, ist alles weg. Unter „Mehr“ → „Sichern und umziehen“ speicherst Du alles samt Fotos in eine Datei.

**Wie nehme ich alles aufs neue Handy mit?**
Auf dem alten Handy die Sicherung speichern oder teilen, auf dem neuen die App öffnen, denselben Punkt antippen und die Datei auswählen.

**Wie bekomme ich die App auf den Homescreen?**
iPhone: Teilen-Symbol → „Zum Home-Bildschirm". Android: Menü → „App installieren".`,
  },
}

export default function MoreScreen() {
  const vehicle = useActiveVehicle()
  const activities = useVehicleActivities()
  const [topic, setTopic] = useState<string | null>(null)

  const totalCost = useMemo(
    () => activities.reduce((sum, a) => sum + (a.costEur ?? 0), 0),
    [activities],
  )

  return (
    <Page>
      <HomeHeader />

      <div className="anim-fade-up space-y-6">
        <h1 className="text-[24px] font-bold">Mehr</h1>

        {vehicle && (
          <section>
            <SectionTitle title="Kostenübersicht" />
            <Card>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[12px] text-ink-faint">Erfasste Kosten gesamt</p>
                  <p className="tnum mt-1 text-[26px] leading-none font-bold">{formatEur(totalCost)}</p>
                </div>
                <p className="text-[12px] text-ink-muted">
                  {activities.filter((a) => a.costEur).length} Einträge
                </p>
              </div>
              {vehicle.huDue && (
                <p className="mt-3 border-t border-white/8 pt-3 text-[12.5px] text-ink-muted">
                  Nächste HU: {formatDate(vehicle.huDue)} · {formatRelative(vehicle.huDue)}
                </p>
              )}
            </Card>
          </section>
        )}

        <section>
          <SectionTitle title="Fahrzeugakte" />
          <RowGroup>
            <Row
              icon={<Symbol3D name="historie" size={32} />}
              title="Fahrzeughistorie"
              subtitle="Alle Arbeiten und Belege auf einem Zeitstrahl"
              to="/history"
            />
            <Row
              icon={<Symbol3D name="dokumente" size={32} />}
              title="Dokumente"
              subtitle="Fahrzeugschein, Rechnungen, HU-Bericht"
              to="/documents"
            />
            <Row
              icon={<Symbol3D name="tanken" size={32} />}
              title="Tank- und Ladebuch"
              subtitle="Zeigt, was Dein Auto wirklich verbraucht"
              to="/fuel"
            />
            <Row
              icon={<Symbol3D name="kalender" size={32} />}
              title="Meine Woche"
              subtitle="Kilometer, Ausgaben und Verbrauch"
              to="/week"
            />
            <Row
              icon={<Symbol3D name="verkaufen" size={32} />}
              title="Verkaufsmappe"
              subtitle="Fotos, Daten und Historie als PDF für Käufer"
              to="/sale"
            />
            <Row
              icon={<Symbol3D name="schild" size={32} />}
              title="Sichern und umziehen"
              subtitle="Alles samt Fotos sichern oder aufs neue Handy holen"
              to="/backup"
            />
          </RowGroup>
        </section>

        <section>
          <SectionTitle title="Werkstatt-Werkzeuge" />
          <RowGroup>
            <Row
              icon={<Symbol3D name="kamera" size={32} />}
              title="Teil im Foto finden"
              subtitle="Motorraum fotografieren, KI markiert die Bauteile"
              to="/part-finder"
            />
            <Row
              icon={<Symbol3D name="sparschwein" size={32} />}
              title="Was kostet mich das Auto?"
              subtitle="Wertverlust, Steuer, Sprit und Wartung pro Monat"
              to="/costs"
            />
            <Row
              icon={<Symbol3D name="formular" size={32} />}
              title="Kostenvoranschlag"
              subtitle="Positionen zusammenstellen wie in der Werkstatt"
              to="/quote"
            />
            <Row
              icon={<Symbol3D name="lupe" size={32} />}
              title="Fahrzeug nachschlagen"
              subtitle="Gebrauchtwagen prüfen, ohne ihn anzulegen"
              to="/lookup"
            />
            <Row
              icon={<Symbol3D name="glocke" size={32} />}
              title="Erinnerungen"
              subtitle="HU, Wartung und Ablaufdaten in Deinen Kalender legen"
              to="/reminders"
            />
            <Row
              icon={<Symbol3D name="waage" size={32} />}
              title="Fahrzeuge vergleichen"
              subtitle="Kosten, Wertverlust und Marktwert nebeneinander"
              to="/compare"
            />
          </RowGroup>
        </section>

        <section>
          <SectionTitle title="Alle Bereiche" />
          <RowGroup>
            <Row icon={<Symbol3D name="werkzeug" size={32} />} title="Kleiner Mechaniker" to="/mechanic" />
            <Row icon={<Symbol3D name="diagnose" size={32} />} title="Diagnose" to="/diagnosis" />
            <Row icon={<Symbol3D name="wartung" size={32} />} title="Wartungsplan" to="/maintenance" />
            <Row icon={<Symbol3D name="handbuch" size={32} />} title="Handbuch" to="/manual" />
            <Row icon={<Symbol3D name="anleitung" size={32} />} title="Anleitungen" to="/guides" />
            <Row icon={<Symbol3D name="marktwert" size={32} />} title="Marktwert" to="/value" />
            <Row icon={<Symbol3D name="bremse" size={32} />} title="Teile & Preise" to="/parts" />
            <Row icon={<Symbol3D name="rechner" size={32} />} title="Reparaturkosten" to="/repair-costs" />
            <Row icon={<Symbol3D name="werkstatt" size={32} />} title="Werkstatt finden" to="/workshops" />
            <Row icon={<Symbol3D name="strom" size={32} />} title="Auto-Quiz" to="/quiz" />
          </RowGroup>
        </section>

        <section>
          <SectionTitle title="Rund ums Fahrzeug" />
          <RowGroup>
            <Row icon={<Symbol3D name="erste-hilfe" size={32} />} title="Versicherungen" onClick={() => setTopic('insurance')} />
            <Row icon={<Symbol3D name="euro" size={32} />} title="Steuern & Abgaben" onClick={() => setTopic('tax')} />
            <Row icon={<Symbol3D name="schild" size={32} />} title="HU / AU-Termine" onClick={() => setTopic('hu')} />
            <Row icon={<Symbol3D name="warndreieck" size={32} />} title="Rückruf-Check" onClick={() => setTopic('recall')} />
            <Row icon={<Symbol3D name="notiz" size={32} />} title="Fahrtenbuch" onClick={() => setTopic('logbook')} />
          </RowGroup>
        </section>

        <section>
          <SectionTitle title="App" />
          <RowGroup>
            <Row icon={<InfinityIcon size={17} />} title="MERAQ Welt" subtitle="Auto, Familie und Tiere" to="/ecosystem" />
            <Row icon={<Symbol3D name="einstellungen" size={32} />} title="Einstellungen" to="/settings" />
            <Row icon={<Symbol3D name="schild" size={32} />} title="Datenschutz" onClick={() => setTopic('privacy')} />
            <Row icon={<HelpCircle size={17} />} title="Hilfe & Kontakt" onClick={() => setTopic('help')} />
          </RowGroup>
        </section>

        <EstimateNote>
          Die Infotexte sind allgemeine Erklärungen zur Rechtslage in Deutschland (Stand 2026) und keine
          Rechts- oder Steuerberatung. Verbindlich sind immer die Angaben der zuständigen Stelle.
        </EstimateNote>
      </div>

      <Sheet open={!!topic} onClose={() => setTopic(null)} title={topic ? INFO_TOPICS[topic].title : ''}>
        {topic && (
          <div className="space-y-3 text-[14px] leading-relaxed text-ink-muted">
            {INFO_TOPICS[topic].body.split('\n\n').map((p, i) => (
              <p key={i}>
                {p.split(/(\*\*[^*]+\*\*)/).map((part, j) =>
                  part.startsWith('**') ? (
                    <strong key={j} className="font-semibold text-ink">
                      {part.slice(2, -2)}
                    </strong>
                  ) : (
                    part
                  ),
                )}
              </p>
            ))}
            {(topic === 'privacy' || topic === 'help') && (
              <a href="https://meraq.app/impressum" target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-medium text-brand-blue">
                Impressum und Kontakt öffnen
              </a>
            )}
            <div className="flex items-start gap-2 rounded-xl bg-white/4 px-3 py-2.5 text-[12px] text-ink-faint">
              <CircleHelp size={14} className="mt-0.5 shrink-0" />
              Frag den KI-Assistenten, wenn Du dazu etwas Konkretes zu Deinem Fahrzeug wissen willst.
            </div>
          </div>
        )}
      </Sheet>
    </Page>
  )
}
