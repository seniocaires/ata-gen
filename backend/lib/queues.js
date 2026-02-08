const QUEUES = [
  "Validando",
  "Extraindo áudio",
  "Diarizando",
  "Gerando ATAs usando I.A",
  "Gerando .docx",
  "Pronto para download",
  "Erro"
];

const NEXT_QUEUE = {
  "Validando": "Extraindo áudio",
  "Extraindo áudio": "Diarizando",
  "Diarizando": "Gerando ATAs usando I.A",
  "Gerando ATAs usando I.A": "Gerando .docx",
  "Gerando .docx": "Pronto para download"
};

module.exports = {
  QUEUES,
  NEXT_QUEUE
};
