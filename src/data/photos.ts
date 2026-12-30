import garda from '../assets/photos/garda.webp'
import kueste from '../assets/photos/kueste.webp'
import alpen from '../assets/photos/alpen.webp'
import romantisch from '../assets/photos/romantisch.webp'
import schwarzwald from '../assets/photos/schwarzwald.webp'
import mosel from '../assets/photos/mosel.webp'
import wein from '../assets/photos/wein.webp'
import maerchen from '../assets/photos/maerchen.webp'
import pass_ from '../assets/photos/pass.webp'

/**
 * Landschaftsfotos aus Wikimedia Commons, zugeschnitten und verkleinert. Sie liegen der App
 * bei, damit kein fremder Server abgefragt wird. Urheber, Lizenz und Hinweis auf die Änderung
 * sind Lizenzpflicht und stehen sichtbar unter „Entdecken" → Bildnachweise.
 */
export const PHOTOS = {
  garda: {
    src: garda,
    title: "Blick Richtung Torbole - panoramio",
    author: "qwesy qwesy",
    license: "CC BY 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by/3.0/deed.de",
    page: "https://commons.wikimedia.org/wiki/File:Blick_Richtung_Torbole_-_panoramio.jpg",
  },
  kueste: {
    src: kueste,
    title: "Amalfi Coast (247891385)",
    author: "Kailash U",
    license: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.de",
    page: "https://commons.wikimedia.org/wiki/File:Amalfi_Coast_(247891385).jpeg",
  },
  alpen: {
    src: alpen,
    title: "20170822 Motorboot am Königssee, Schönau (00904)",
    author: "Günter Seggebäing, Coesfeld",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.de",
    page: "https://commons.wikimedia.org/wiki/File:20170822_Motorboot_am_K%C3%B6nigssee,_Sch%C3%B6nau_(00904).jpg",
  },
  romantisch: {
    src: romantisch,
    title: "Alpsee Neuschwanstein",
    author: "Dmytro Balkhovitin",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/deed.de",
    page: "https://commons.wikimedia.org/wiki/File:Alpsee_Neuschwanstein.jpg",
  },
  schwarzwald: {
    src: schwarzwald,
    title: "B500 golden hour",
    author: "Smilla Heckel",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/deed.de",
    page: "https://commons.wikimedia.org/wiki/File:B500_golden_hour.jpg",
  },
  mosel: {
    src: mosel,
    title: "Bremm 0017",
    author: "H.Peierl",
    license: "CC BY 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by/3.0/deed.de",
    page: "https://commons.wikimedia.org/wiki/File:Bremm_0017.jpg",
  },
  wein: {
    src: wein,
    title: "Herbst IMG 3735",
    author: "Fischer.H",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.de",
    page: "https://commons.wikimedia.org/wiki/File:Herbst_IMG_3735.jpg",
  },
  maerchen: {
    src: maerchen,
    title: "00 8133 Hann. Münden - Niedersachsen",
    author: "W. Bulach",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/deed.de",
    page: "https://commons.wikimedia.org/wiki/File:00_8133_Hann._M%C3%BCnden_-_Niedersachsen.jpg",
  },
  pass: {
    src: pass_,
    title: "Stelvio Pass Bormio side 2",
    author: "kallerna",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/deed.de",
    page: "https://commons.wikimedia.org/wiki/File:Stelvio_Pass_Bormio_side_2.jpg",
  },
}

export type PhotoId = keyof typeof PHOTOS
