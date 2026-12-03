# CRIZA - Guia Rápido de Uso

## 🌐 Acesso
- **Frontend:** http://localhost:5173
- **Backend API:** http://127.0.0.1:8000

## 📱 Páginas Principais

### Dashboard (http://localhost:5173/dashboard)
- Visão geral do sistema
- Métricas de aprendizagem, conversas e biblioteca
- Atalhos para agentes

### Assistant (http://localhost:5173/assistant)
**Chat multimodal com CRIZA:**

#### ⌨️ Chat de Texto
1. Digite sua pergunta médica em Português
2. Ex: "O que é hipertensão arterial?"
3. Pressione Enter ou clique em SEND

#### 📎 Análise de Imagem (Multimodal)
**Forma correta:**
1. Clique no botão **📎 "Anexar imagem"** (ao lado do input)
2. Selecione uma imagem do seu computador
3. Formatos aceitos: JPEG, PNG, WebP
4. Digite sua pergunta sobre a imagem
5. Ex: "Descreva esta lâmina histológica"

**Forma incorreta (não funciona):**
- ❌ Pressionar Ctrl+V para colar da área de transferência
- ❌ "Cannot read "clipboard" (this model does not support image input)"

#### 🎤 Voice Cloning
- Clique em "Voz activa" para selecionar perfil de voz
- Perfis salvos são clonados via ElevenLabs ou Fish Audio
- Fallback: síntese de voz do navegador

## 🔧 Agentes Especializados

O CRIZA tem 12 agentes médicos:

| Agente | Especialidade | Para quê? |
|--------|--------------|-----------|
| **Medical Tutor** | Ensino médico | Explicação de conceitos, tutoria |
| **Medical Research** | Investigação | Artigos, literatura, evidências |
| **Anatomy & Physiology** | Anatomia/fisiologia | Modelos 3D, estruturas corporais |
| **Master Agent** | Orquestração | Encaminha para os agentes acima |
| **Clinical Diagnosis** | Diagnóstico | Raciocínio clínico educativo |
| **Radiology** | Radiologia | RX, TC, RM analysis |
| **Pharmacology** | Farmacologia | Mecanismos, interações medicamentosas |
| **Nursing** | Enfermagem | Práticas de enfermagem |
| **Genetics** | Genética médica | Hereditariedade, variantes genéticas |
| **Emergency** | Emergência | Protocolos agudos, triagem |
| **Surgery** | Cirurgia | Anatomia cirúrgica, preparo |
| **Public Health** | Saúde pública | Epidemiologia, políticas |

**Como usar:**
1. Vá em `/agents` para ver todos os agentes
2. No assistant, o Master Agent roteia automaticamente
3. Ou selecione manualmente agente específico

## 📚 Biblioteca de Conhecimento

### Upload de Documentos
1. Vá em `/library` ou use `/knowledge` no menu
2. Clique em "Upload" 
3. Selecione PDF, TXT ou MD
4. Adicione título e categoria (opcional)
5. O documento será indexado para busca semântica

### Pesquisa Semântica
1. Na biblioteca, use o campo de busca
2. Digite sua pergunta médica
3. Resultados virão com citações e páginas

## 📊 Progresso Acadêmico

### Rastreamod de aprendizado
1. Acesse `/progress` 
2. Veja seus módulos e progresso (%)
3. Subjects tracking:
   - Anatomia cardiovascular
   - Fisiologia respiratória
   - Farmacologia antimicrobianos
   - Semiologia médica

### Como atualizar progresso
- As conversas são salvas automaticamente no Supabase
- O sistema tracking usa `learning_progress` table
- Professores podem ver o progresso por usuário

## 👤 Autenticação (Supabase)

### Login/Registro
1. Acesse `/login` ou `/register`
2. Use email e senha
3. Ou crie conta rápida

### Dados após login
- Seu histórico de conversas é salvo
- Progresso acadêmico é trackeado
- Perfis de voz são persistidos
- Documentos da biblioteca são do usuário

## ⚠️ Solução de Problemas

### Erro: "Cannot read "clipboard""
**Causa:** Colar imagem via Ctrl+V não suportado pelo modelo Gemini atual
**Solução:** Use botão 📎 para upload de arquivo

### Erro: "API not available" ou conexão recusada
**Verifique:**
1. Backend rodando em http://127.0.0.1:8000
2. Frontend rodando em http://localhost:5173
3. Variável de ambiente `VITE_API_URL` no frontend

### Lentidão nas respostas
- Verifique se a chave API Gemini está válida
- O modelo pode levar 2-5 segundos para responder
- Em modo offline, usa fallback conversacional

### Banco de dados não conectado
- No `.env` backend, substitua `[SUA_SENHA_DO_SUPABASE]` pela senha real
- Ou defina `DATABASE_URL` corretamente para PostgreSQL

## 🛠️ Comandos úteis

### Reiniciar Frontend
```bash
cd C:\Projetos\CRIZA\frontend
.\node_modules\.bin\vite dev --host --port 5173
```

### Reiniciar Backend
```bash
cd C:\Projetos\CRIZA\backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Health Check
```bash
curl http://127.0.0.1:8000/api/health
```

## 📋 Atalhos Rápidos

| Ação | Atalho | Página |
|------|--------|--------|
| Novo chat | - | /assistant |
| Ver agentes | - | /agents |
| Ver progresso | - | /progress |
| Upload documento | - | /library ou /knowledge |
| Login/Sair | - | /login / /auth |
| Dashboard inicial | - | /dashboard |

---

**Pronto para testar?** Acesse http://localhost:5173 e comece com: "O que é hipertensão arterial?"