import { messages } from "../define";

/** This phone: notifications, expenses saved offline, signing out. */
export const device = messages({
  es: {
    push: {
      label: "Avisos",
      title: "Avisos en este teléfono",
      turnOn: "Activar avisos",
      turnOff: "Desactivar avisos",
      unsupported: "Este navegador no recibe avisos.",
      installFirst: "En iPhone, primero agrega la app a tu pantalla de inicio: Compartir → Agregar a inicio. Luego actívalos desde ahí.",
      denied: "Bloqueaste los avisos para esta app. Puedes permitirlos en los ajustes del navegador.",
      off: "Te avisamos solo lo que necesita de ti: un pago por confirmar, un cambio en tu parte. El resto, en un resumen por la noche.",
      on: "Activados en este teléfono. Solo lo que necesita de ti, y un resumen por la noche.",
    },
    pending: {
      label: "Gastos sin subir",
      waiting: { one: "1 gasto espera señal", other: "{n} gastos esperan señal" },
      notSent: "Gastos sin subir",
      body: "Están guardados en este teléfono. Se suben solos al volver la conexión.",
      uploading: "Subiendo…",
      uploadNow: "Subir ya",
      failed: "No se pudo subir: {error}",
      discard: "Descartar",
    },
    signOut: {
      cta: "Cerrar sesión",
      pending: "Cerrando…",
      confirm: {
        one: "En este teléfono hay 1 gasto que aún no sube. Si cierras sesión ahora, se pierde. ¿Seguir igual?",
        other: "En este teléfono hay {n} gastos que aún no suben. Si cierras sesión ahora, se pierden. ¿Seguir igual?",
      },
    },
  },
  en: {
    push: {
      label: "Notifications",
      title: "Notifications on this phone",
      turnOn: "Turn on notifications",
      turnOff: "Turn off notifications",
      unsupported: "This browser can't get notifications.",
      installFirst: "On iPhone, first add the app to your home screen: Share → Add to Home Screen. Then turn them on from there.",
      denied: "You blocked notifications for this app. You can allow them in your browser settings.",
      off: "We only tell you what needs you: a payment to confirm, a change to your share. Everything else comes in a summary at night.",
      on: "On for this phone. Only what needs you, plus a summary at night.",
    },
    pending: {
      label: "Expenses not uploaded",
      waiting: { one: "1 expense is waiting for signal", other: "{n} expenses are waiting for signal" },
      notSent: "Expenses not uploaded",
      body: "They're saved on this phone and upload on their own when you're back online.",
      uploading: "Uploading…",
      uploadNow: "Upload now",
      failed: "Couldn't upload: {error}",
      discard: "Discard",
    },
    signOut: {
      cta: "Sign out",
      pending: "Signing out…",
      confirm: {
        one: "There's 1 expense on this phone that hasn't uploaded yet. If you sign out now, it'll be lost. Continue anyway?",
        other: "There are {n} expenses on this phone that haven't uploaded yet. If you sign out now, they'll be lost. Continue anyway?",
      },
    },
  },
});
