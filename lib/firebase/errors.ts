export class FirebaseConfigError extends Error {
  readonly missing: string[];

  constructor(missing: string[]) {
    super(
      `Configuração do Firebase incompleta. Variáveis ausentes: ${missing.join(', ')}. ` +
        'Veja .env.example e o README.',
    );
    this.name = 'FirebaseConfigError';
    this.missing = missing;
  }
}
