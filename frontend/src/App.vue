<template>
  <v-app class="app-shell">
    <v-main>
      <v-container class="py-10">
        <v-row justify="center">
          <v-col cols="12" md="8" lg="6">
            <v-card class="pa-6 panel" elevation="4">
              <v-card-title class="text-h5 text-center">ATA-Gen</v-card-title>
              <v-card-subtitle class="text-center">
                Gerador de ATA à partir do vídeo
              </v-card-subtitle>

              <v-card-text v-if="view === 'home'">
                <div class="home-actions">
                  <v-btn
                    class="home-action"
                    color="primary"
                    variant="outlined"
                    size="large"
                    @click="view = 'send'"
                  >
                    <v-icon start>mdi-upload</v-icon>
                    Enviar
                  </v-btn>
                  <v-btn
                    class="home-action"
                    color="primary"
                    variant="outlined"
                    size="large"
                    @click="view = 'track'"
                  >
                    <v-icon start>mdi-magnify</v-icon>
                    Acompanhar
                  </v-btn>
                </div>
              </v-card-text>

              <v-card-text v-else>
                <div class="d-flex align-center justify-space-between mb-4">
                  <div class="text-subtitle-1"></div>
                  <v-btn variant="text" @click="view = 'home'">Voltar</v-btn>
                </div>

                <template v-if="view === 'send'">
                  <v-sheet
                    class="drop-zone"
                    :class="{ 'drop-zone--active': isDragging }"
                    rounded="lg"
                    elevation="0"
                    @click="openPicker"
                    @dragover.prevent="onDragOver"
                    @dragleave.prevent="onDragLeave"
                    @drop.prevent="onDrop"
                  >
                    <div class="drop-zone__content">
                      <v-icon size="36" color="primary">mdi-video</v-icon>
                      <div
                        class="text-subtitle-2 drop-zone__hint"
                        :class="{ 'drop-zone__hint--muted': file }"
                      >
                        Selecione o arquivo do computador ou arraste e solte o
                        arquivo aqui.
                      </div>
                      <div class="text-caption">Apenas arquivos .mp4</div>
                      <v-chip
                        v-if="file"
                        color="primary"
                        variant="flat"
                        size="large"
                        class="drop-zone__chip"
                      >
                        {{ file.name }}
                      </v-chip>
                    </div>
                  </v-sheet>

                  <v-file-input
                    ref="fileInput"
                    v-model="file"
                    accept=".mp4,video/mp4"
                    label="Upload (.mp4)"
                    :error="!!fieldError"
                    :error-messages="fieldError"
                    show-size
                    density="comfortable"
                    class="sr-only"
                    @update:model-value="onFileChange"
                  />

                  <v-card-actions class="justify-end px-0">
                    <v-btn
                      color="primary"
                      :loading="loading"
                      :disabled="!file || loading"
                      @click="onSubmit"
                    >
                      Enviar
                    </v-btn>
                  </v-card-actions>
                </template>

                <template v-else>
                  <v-text-field
                    v-model="lookupId"
                    label="Acompanhar protocolo existente"
                    placeholder="Cole o ID aqui"
                    density="comfortable"
                    clearable
                  />
                  <v-btn
                    color="secondary"
                    variant="outlined"
                    :disabled="!lookupId || loading"
                    @click="startTrackingById"
                  >
                    Acompanhar
                  </v-btn>
                </template>

                <v-progress-linear
                  v-if="loading"
                  :model-value="progress"
                  height="8"
                  rounded
                  class="mt-4"
                />

                <v-alert
                  v-if="message"
                  :type="messageType"
                  variant="tonal"
                  class="mt-4"
                >
                  {{ message }}
                </v-alert>

                <v-card
                  v-if="view === 'send' && statusId"
                  class="mt-4 protocol-card"
                  variant="outlined"
                >
                  <v-card-text class="d-flex align-center justify-space-between">
                    <div>
                      <div class="text-caption">Protocolo (ID)</div>
                      <div class="text-h6 protocol-id">{{ statusId }}</div>
                    </div>
                    <v-btn
                      color="primary"
                      variant="tonal"
                      @click="copyProtocol"
                    >
                      Copiar
                    </v-btn>
                  </v-card-text>
                </v-card>

                <v-alert
                  v-if="statusQueue"
                  :color="statusColor"
                  variant="tonal"
                  class="mt-6"
                >
                  <div class="d-flex align-center ga-2">
                    Status atual:
                    <v-chip :color="statusColor" variant="flat" size="small">
                      {{ statusQueue }}
                    </v-chip>
                    <v-progress-circular
                      v-if="showStatusLoading"
                      indeterminate
                      size="18"
                      width="2"
                      color="currentColor"
                    />
                  </div>
                </v-alert>

                <div
                  v-if="statusId && isReadyForDownload"
                  class="d-flex flex-column ga-2 mt-4"
                >
                  <div class="text-subtitle-2">Downloads</div>
                  <v-btn
                    color="success"
                    variant="outlined"
                    :href="`${backendBase}/download/${statusId}/estruturada`"
                    target="_blank"
                  >
                    ATA estruturada (.docx)
                  </v-btn>
                  <v-btn
                    color="success"
                    variant="outlined"
                    :href="`${backendBase}/download/${statusId}/falas`"
                    target="_blank"
                  >
                    ATA por falas (.docx)
                  </v-btn>
                  <v-btn
                    color="success"
                    variant="outlined"
                    :href="`${backendBase}/download/${statusId}/resumo`"
                    target="_blank"
                  >
                    Resumo executivo (.docx)
                  </v-btn>
                </div>

                <v-alert
                  v-if="errorDetails"
                  type="error"
                  variant="tonal"
                  class="mt-4"
                >
                  <div class="text-subtitle-2">Erro</div>
                  <div class="text-body-2">
                    {{ errorDetails.error || "Erro desconhecido" }}
                  </div>
                  <div v-if="errorDetails.log" class="mt-2 text-caption">
                    Log: {{ errorDetails.log }}
                  </div>
                  <div v-if="errorDetails.stack" class="mt-2 text-caption">
                    Stack: {{ errorDetails.stack }}
                  </div>
                </v-alert>
              </v-card-text>

            </v-card>
          </v-col>
        </v-row>
      </v-container>
    </v-main>
  </v-app>
</template>

<script setup>
import { ref, computed } from "vue";

const file = ref(null);
const fileInput = ref(null);
const view = ref("home");
const fieldError = ref("");
const message = ref("");
const messageType = ref("info");
const loading = ref(false);
const progress = ref(0);
const isDragging = ref(false);
const statusId = ref("");
const statusQueue = ref("");
const statusColor = ref("info");
const showStatusLoading = ref(false);
const lookupId = ref("");
const backendBase = "http://localhost:3000";
const errorDetails = ref(null);
let statusTimer = null;

const isMp4 = (selectedFile) => {
  if (!selectedFile) return false;
  return (
    selectedFile.type === "video/mp4" ||
    selectedFile.name.toLowerCase().endsWith(".mp4")
  );
};

const normalizeFile = (value) => {
  if (Array.isArray(value)) return value[0] || null;
  return value || null;
};

const onFileChange = (selectedFile) => {
  message.value = "";
  fieldError.value = "";
  const normalized = normalizeFile(selectedFile);
  if (!normalized) {
    file.value = null;
    return;
  }
  if (!isMp4(normalized)) {
    fieldError.value = "Apenas arquivos .mp4 sao permitidos.";
    file.value = null;
    return;
  }
  file.value = normalized;
};

const openPicker = () => {
  const input = fileInput.value?.$el?.querySelector("input");
  if (input) {
    input.click();
  }
};

const onDragOver = () => {
  isDragging.value = true;
};

const onDragLeave = () => {
  isDragging.value = false;
};

const onDrop = (event) => {
  isDragging.value = false;
  const droppedFile = event.dataTransfer?.files?.[0];
  if (!droppedFile) return;
  onFileChange(droppedFile);
};

const onSubmit = () => {
  if (!file.value || loading.value) return;
  if (!isMp4(file.value)) {
    fieldError.value = "Apenas arquivos .mp4 sao permitidos.";
    return;
  }

  loading.value = true;
  progress.value = 0;
  message.value = "";
  fieldError.value = "";

  const formData = new FormData();
  formData.append("video", file.value);

  const xhr = new XMLHttpRequest();
  xhr.open("POST", `${backendBase}/upload`);

  xhr.upload.addEventListener("progress", (event) => {
    if (event.lengthComputable) {
      progress.value = Math.round((event.loaded / event.total) * 100);
    }
  });

  xhr.addEventListener("load", () => {
    loading.value = false;
    if (xhr.status >= 200 && xhr.status < 300) {
      const data = JSON.parse(xhr.responseText || "{}");
      messageType.value = "success";
      const originalName = data.originalName || "arquivo";
      message.value = `Upload concluido: ${originalName}`;
      progress.value = 100;
      statusId.value = data.id || "";
      lookupId.value = statusId.value;
      if (statusId.value) {
        startStatusPolling(statusId.value);
      }
    } else {
      const errorData = JSON.parse(xhr.responseText || "{}");
      messageType.value = "error";
      message.value = errorData.error || "Falha no upload";
    }
  });

  xhr.addEventListener("error", () => {
    loading.value = false;
    messageType.value = "error";
    message.value = "Erro de rede ao enviar o video.";
  });

  xhr.send(formData);
};

const startTrackingById = () => {
  if (!lookupId.value) return;
  statusId.value = lookupId.value.trim();
  if (!statusId.value) return;
  startStatusPolling(statusId.value);
};

const copyProtocol = async () => {
  if (!statusId.value) return;
  try {
    await navigator.clipboard.writeText(statusId.value);
    messageType.value = "success";
    message.value = "Protocolo copiado para a area de transferencia.";
  } catch (error) {
    messageType.value = "error";
    message.value = "Nao foi possivel copiar o protocolo.";
  }
};

const fetchStatus = async (id) => {
  const response = await fetch(`${backendBase}/status/${id}`);
  if (!response.ok) {
    throw new Error("Falha ao consultar status");
  }
  return response.json();
};

const startStatusPolling = (id) => {
  if (statusTimer) {
    clearInterval(statusTimer);
  }
  statusQueue.value = "Validando";
  statusColor.value = getStatusColor(statusQueue.value);
  showStatusLoading.value = isInProgressStatus(statusQueue.value);
  errorDetails.value = null;
  statusTimer = setInterval(async () => {
    try {
      const data = await fetchStatus(id);
      statusQueue.value = data.status || "";
      statusColor.value = getStatusColor(statusQueue.value);
      showStatusLoading.value = isInProgressStatus(statusQueue.value);
      if (
        data.status === "Pronto para download" ||
        data.status === "Erro"
      ) {
        if (data.status === "Erro") {
          errorDetails.value = data.error || (await fetchErrorWithRetry(id));
        }
        clearInterval(statusTimer);
        statusTimer = null;
      }
    } catch (error) {
      messageType.value = "error";
      message.value = error.message || "Falha ao consultar status";
      clearInterval(statusTimer);
      statusTimer = null;
    }
  }, 2000);
};

const isInProgressStatus = (status) => {
  return status !== "Erro" && status !== "Pronto para download";
};

const isReadyForDownload = computed(() => {
  return statusQueue.value?.toLowerCase() === "pronto para download";
});

const fetchError = async (id) => {
  const response = await fetch(`${backendBase}/status/${id}/error`);
  if (!response.ok) {
    return null;
  }
  const data = await response.json();
  return data.error || null;
};

const fetchErrorWithRetry = async (id, attempts = 3, delayMs = 3000) => {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const data = await fetchError(id);
    if (data) return data;
    if (attempt < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return null;
};

const getStatusColor = (status) => {
  const map = {
    "Validando": "blue",
    "Extraindo áudio": "indigo",
    "Diarizando": "deep-purple",
    "Gerando ATAs usando I.A": "teal",
    "Gerando .docx": "orange-darken-2",
    "Pronto para download": "green",
    "Erro": "red"
  };
  return map[status] || "grey";
};
</script>

<style scoped>
.app-shell {
  min-height: 100vh;
  background:
    radial-gradient(900px 500px at 15% 10%, rgba(30, 64, 175, 0.12), transparent 60%),
    radial-gradient(800px 500px at 85% 20%, rgba(37, 99, 235, 0.1), transparent 60%),
    radial-gradient(700px 500px at 70% 90%, rgba(30, 58, 138, 0.08), transparent 60%),
    linear-gradient(180deg, #f5f7fb 0%, #eef2f8 100%);
  font-family: "Palatino Linotype", "Book Antiqua", Palatino, "Times New Roman", serif;
}

.panel {
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid rgba(30, 64, 175, 0.12);
  box-shadow:
    0 24px 60px rgba(30, 64, 175, 0.14),
    0 10px 28px rgba(30, 64, 175, 0.1);
  backdrop-filter: blur(6px);
}

.panel :deep(.v-card-title) {
  letter-spacing: 0.5px;
}

.drop-zone {
  border: 2px dashed #cfd8dc;
  padding: 1.5rem;
  text-align: center;
  cursor: pointer;
  transition: border-color 0.2s ease, background-color 0.2s ease;
}

.drop-zone--active {
  border-color: #1e40af;
  background-color: #edf2ff;
}

.drop-zone__content {
  display: grid;
  gap: 0.5rem;
  justify-items: center;
}

.drop-zone__hint--muted {
  color: rgba(0, 0, 0, 0.6);
}

.drop-zone__chip {
  font-weight: 600;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.protocol-card {
  border-color: #1e40af;
  background: #eef3ff;
}

.protocol-id {
  font-weight: 700;
  letter-spacing: 0.5px;
}

.home-actions {
  display: flex;
  gap: 1.5rem;
  justify-content: center;
  flex-wrap: wrap;
}

.home-action {
  width: 25vw;
  min-width: 200px;
  aspect-ratio: 1 / 1;
  font-size: 1.1rem;
  font-weight: 600;
  border-width: 2px;
  box-shadow: 0 12px 24px rgba(30, 64, 175, 0.18);
  color: #1e3a8a;
  border-color: rgba(30, 64, 175, 0.4);
}
</style>
