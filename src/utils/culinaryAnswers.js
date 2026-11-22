const normalize = (value) => String(value || '')
  .toLocaleLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[¿?¡!.,;:]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const durationInStep = (text) => {
  const match = text.match(/(\d+)\s*(horas?|hrs?|minutos?|mins?|segundos?|segs?)\b/i);
  if (!match) return null;
  const unit = match[2].toLocaleLowerCase()[0];
  return `${match[1]} ${unit === 'h' ? 'hora(s)' : unit === 'm' ? 'minuto(s)' : 'segundo(s)'}`;
};

export function answerCulinaryQuestion(question, recipe, stepIndex) {
  const text = normalize(question);
  const steps = recipe?.steps || [];
  const currentStep = steps[stepIndex] || '';
  const currentTip = recipe?.tips?.[stepIndex + 1];

  if (/(temperatura|grados|horno|a cuanto|a que temperatura)/.test(text)) {
    const temperature = [currentStep, ...steps].join(' ').match(/\b\d{2,3}\s*°?\s*c\b/i);
    if (temperature) return `La receta indica ${temperature[0].replace(/\s+/g, '')}.`;
    return 'La receta no especifica una temperatura para este paso; no quiero inventar una.';
  }

  if (/(cuando|como se si|como saber|esta listo|esta cocido|punto de coccion|que significa|como hago|explica|ayuda)/.test(text)) {
    if (currentTip) return currentTip;
    if (currentStep) return `En el paso ${stepIndex + 1}: ${currentStep}`;
  }

  if (/(cuanto tiempo|cuanto tarda|cuanto dura|por cuanto tiempo|cuanto cocino|cuanto horneo)/.test(text)) {
    const duration = durationInStep(currentStep);
    if (duration) return `Este paso indica ${duration}.`;
    if (recipe?.time) return `El tiempo total estimado de la receta es de ${recipe.time} minutos.`;
    return 'La receta no especifica el tiempo para este paso.';
  }

  if (/(salsa|sopa|crema)/.test(text) && /(liquid|aguad|no espesa)/.test(text)) {
    return 'Cocínala destapada a fuego bajo o medio, moviendo, para que evapore poco a poco. Si hace falta, agrega una mezcla pequeña de fécula disuelta en agua fría y vuelve a cocinarla.';
  }
  if (/(salsa|sopa|crema)/.test(text) && /(muy espesa|demasiado espesa|espesa)/.test(text)) {
    return 'Agrega caldo, agua o el líquido de la receta poco a poco, mezclando, hasta lograr la consistencia que buscas.';
  }
  if (/(salad|mucha sal|pasado de sal)/.test(text)) {
    return 'Si aún puedes, diluye con un poco de líquido sin sal o añade más ingredientes sin sazonar. Hazlo gradualmente y prueba antes de agregar más sal.';
  }
  if (/(quemad|se quemo|se esta quemando)/.test(text)) {
    return 'Retírala del fuego y pásala a otro recipiente sin raspar el fondo quemado; así evitas mezclar el sabor amargo.';
  }
  if (/(seco|reseco)/.test(text)) {
    return 'Retíralo del fuego y agrega un poco de salsa o caldo de la receta. Déjalo reposar tapado unos minutos para que recupere humedad.';
  }

  return null;
}
