import {
  createHostedSignalProtocolClient,
  hostedSignalProtocolRelaySandboxIdentity,
} from "@open-e2ee/signal-protocol-sdk";
import { indexedDbStore } from "@open-e2ee/signal-protocol-sdk/local/store/web";
import { inMemoryStore } from "@open-e2ee/signal-protocol-sdk/local/store/memory";
import "./style.css";

const $ = (id) => document.getElementById(id);
let alice, bob, charlie;
let bobReceived = null;
let charlieReceived = null;
let resolveBob;
let resolveCharlie;
const waitFor = (getter, ms = 15000) => new Promise((resolve, reject) => {
  const started = Date.now();
  const timer = setInterval(() => {
    const value = getter();
    if (value) { clearInterval(timer); resolve(value); }
    else if (Date.now() - started > ms) { clearInterval(timer); reject(new Error("Истекло время ожидания доставки.")); }
  }, 150);
});

$("connect").addEventListener("click", async () => {
  const relayUrl = $("relay").value.trim();
  if (!relayUrl) { $("connectStatus").textContent = "Вставь Sandbox URL."; return; }
  $("connect").disabled = true;
  $("connectStatus").textContent = "Создаю Alice, Bob и Charlie…";
  try {
    const aliceStore = await indexedDbStore();
    alice = await createHostedSignalProtocolClient({
      adapters: { storage: aliceStore },
      hosted: { relayUrl, getIdentityAssertion: hostedSignalProtocolRelaySandboxIdentity(aliceStore) },
    });
    const bobStore = inMemoryStore();
    bob = await createHostedSignalProtocolClient({
      adapters: { storage: bobStore },
      hosted: { relayUrl, getIdentityAssertion: hostedSignalProtocolRelaySandboxIdentity(bobStore) },
    });
    const charlieStore = inMemoryStore();
    charlie = await createHostedSignalProtocolClient({
      adapters: { storage: charlieStore },
      hosted: { relayUrl, getIdentityAssertion: hostedSignalProtocolRelaySandboxIdentity(charlieStore) },
    });
    bob.registerHook("onMessageDecrypted", async (message) => { bobReceived = message; });
    charlie.registerHook("onMessageDecrypted", async (message) => { charlieReceived = message; });
    bob.startRelaySubscription();
    charlie.startRelaySubscription();
    $("aliceId").textContent = alice.userId;
    $("bobId").textContent = bob.userId;
    $("charlieId").textContent = charlie.userId;
    $("aliceStatus").textContent = "Зарегистрирован в Sandbox";
    $("bobStatus").textContent = "Подписка на входящие включена";
    $("charlieStatus").textContent = "Посторонний клиент подписан";
    $("connectStatus").textContent = "Три независимых тестовых клиента готовы. Alice хранит ключи в IndexedDB; Bob и Charlie используют временное хранилище.";
    $("send").disabled = false;
  } catch (error) {
    $("connectStatus").textContent = "Ошибка: " + (error?.message || String(error));
    $("connect").disabled = false;
  }
});

$("send").addEventListener("click", async () => {
  const content = $("message").value.trim();
  if (!content || !alice || !bob || !charlie) return;
  $("send").disabled = true;
  bobReceived = null; charlieReceived = null;
  $("sendStatus").textContent = "Шифрую и отправляю…";
  $("plain").textContent = "Ожидаю расшифровку на Bob…";
  $("cipher").textContent = "Получаю результат relay…";
  $("thirdStatus").textContent = "Проверяю, что Charlie не получил сообщение…";
  try {
    const result = await alice.send(bob.userId, content);
    $("cipher").textContent = JSON.stringify({
      messageId: result.messageId,
      clientMessageId: result.clientMessageId,
      timestamp: result.timestamp,
      recipientDeviceCount: result.recipientDeviceCount,
      plaintextReturnedBySendResult: false,
      note: "SendResult contains delivery metadata, not the relay's stored ciphertext envelope."
    }, null, 2) + "\\n\\nRelay envelope: ciphertext + routing metadata (per SDK documentation).";
    const received = await waitFor(() => bobReceived);
    $("plain").textContent = JSON.stringify({
      sender: received.senderId,
      recipient: bob.userId,
      decryptedContent: received.content,
      isGroup: received.isGroup,
    }, null, 2);
    await new Promise(resolve => setTimeout(resolve, 3500));
    if (charlieReceived) {
      $("thirdStatus").textContent = "НЕ ПРОЙДЕНО: посторонний клиент получил событие. Нужна проверка адресации и конфигурации.";
    } else {
      $("thirdStatus").textContent = "Charlie не получил событие за время наблюдения. Это подтверждает адресную доставку в тесте, но само по себе не доказывает невозможность криптографической расшифровки перехваченного конверта.";
    }
    $("sendStatus").textContent = "Bob успешно расшифровал сообщение. Это тестовый round trip через Sandbox.";
  } catch (error) {
    $("sendStatus").textContent = "Ошибка теста: " + (error?.message || String(error));
  } finally { $("send").disabled = false; }
});
