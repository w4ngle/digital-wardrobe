import { botReply, helpMessage, todayUrl, welcomeMessage } from '@/lib/bot-messages'
import { allowedTelegramUserIds } from '@/lib/telegram-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { OutfitRequest, dailyOutfitCandidates, learnFeatureWeights, explicitOutfitScore } from '@/lib/recommendations'
import { uniqueDemoItems } from '@/lib/demo-items'
import { Item } from '@/lib/supabase'
import { outfitWidgetState, parseOutfitWidgetAction } from '@/lib/telegram-widget'
import { appUrl, morningOutfitMessage, recommendUrl } from '@/lib/bot-messages'
import { outfitCardToken } from '@/lib/outfit-card-token'
import { moscowDayStart } from '@/lib/date'
import { signItemPhotos } from '@/lib/server-photos'
import { setItemsLaundry } from '@/lib/server-wear'

type TelegramUpdate = {
  message?: {
    chat: { id: number }
    from?: { id: number }
    text?: string
  }
  callback_query?: { id: string, from: { id: number }, data?: string, message?: { chat: { id: number }, message_id: number } }
  widget_query?: {
    id: string
    from: { id: number }
    data: string
    type: { type: string }
    chat?: { id: number }
    message_id?: number
    inline_message_id?: string
  }
}

async function telegram(token: string, method: string, body: Record<string, unknown>) {
  return fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
  })
}

async function handleOutfitAction(token: string, actionData: string, context: {
  userId: number, queryId: string, widget: boolean, chatId?: number, messageId?: number, inlineMessageId?: string,
}) {
  const parsed = parseOutfitWidgetAction(actionData)
  if (!parsed || context.userId !== allowedTelegramUserIds()[0]) return false

  const admin = getSupabaseAdmin()
  const { data: session } = await admin.from('telegram_widget_sessions').select('*').eq('id', parsed.sessionId).single()
  if (!session) {
    await telegram(token, context.widget ? 'answerWidgetQuery' : 'answerCallbackQuery', context.widget
      ? { widget_query_id: context.queryId, data: JSON.stringify({ error: 'Этот образ уже недоступен' }) }
      : { callback_query_id: context.queryId, text: 'Этот образ уже недоступен' })
    return true
  }

  const { data: currentItems } = await admin.from('items').select('*').in('id', session.item_ids)
  let items = (currentItems || []) as Item[]
  let status: 'ready' | 'worn' | 'rejected' = session.status
  let notice = ''

  if (parsed.action === 'wear' && status === 'ready') {
    const { data: claimed, error: claimError } = await admin
      .from('telegram_widget_sessions')
      .update({ status: 'worn' })
      .eq('id', session.id)
      .eq('status', 'ready')
      .select('id')
      .maybeSingle()
    if (claimError) {
      await telegram(token, context.widget ? 'answerWidgetQuery' : 'answerCallbackQuery', context.widget
        ? { widget_query_id: context.queryId, data: JSON.stringify({ error: 'Не удалось сохранить. Попробуйте ещё раз.' }) }
        : { callback_query_id: context.queryId, text: 'Не удалось сохранить. Попробуйте ещё раз.' })
      return true
    }
    if (!claimed) {
      status = 'worn'
      notice = 'Образ уже отмечен'
    } else {
      const { data: wornItems, error: wearError } = await admin.rpc('mark_items_worn', { p_item_ids: items.map((item) => item.id) })
      if (wearError) {
        await admin.from('telegram_widget_sessions').update({ status: 'ready' }).eq('id', session.id)
        status = 'ready'
        notice = 'Не удалось сохранить. Попробуйте ещё раз.'
      } else {
        items = (wornItems || []) as Item[]
        status = 'worn'
        notice = 'Отметила образ на сегодня ✨'
      }
    }
  } else if (parsed.action === 'nope' && status === 'ready') {
    const { data: claimed, error: claimError } = await admin.from('telegram_widget_sessions')
      .update({ status: 'rejected' }).eq('id', session.id).eq('status', 'ready').select('id').maybeSingle()
    if (claimError || !claimed) {
      status = claimError ? 'ready' : 'rejected'
      notice = claimError ? 'Не удалось сохранить. Попробуйте ещё раз.' : 'Оценка уже сохранена'
    } else {
    const { data: outfit, error: outfitError } = await admin.from('outfits').insert({
      name: 'Утренний образ', occasion: 'На каждый день', notes: 'Оценка из Telegram', rating: 1,
    }).select('id').single()
    const { error: linksError } = outfit
      ? await admin.from('outfit_items').insert(items.map((item) => ({ outfit_id: outfit.id, item_id: item.id })))
      : { error: outfitError || new Error('Outfit was not created') }
    if (outfitError || linksError) {
      if (outfit) await admin.from('outfits').delete().eq('id', outfit.id)
      await admin.from('telegram_widget_sessions').update({ status: 'ready' }).eq('id', session.id)
      status = 'ready'
      notice = 'Не удалось сохранить. Попробуйте ещё раз.'
    } else {
      status = 'rejected'
      notice = 'Такое сочетание больше не предложу'
    }
    }
  } else if (parsed.action === 'next' && status === 'ready') {
    const [{ data: wardrobe }, { data: rated }] = await Promise.all([
      admin.from('items').select('*'),
      admin.from('outfits').select('rating, feedback_reasons, outfit_items(item_id)').not('rating', 'is', null).order('created_at', { ascending: false }).limit(5),
    ])
    const preferences = (rated || []).reduce<{ itemScores: Record<string, number>, rejectedCombos: string[][], featureWeights: Record<string, number> }>((value, outfit) => {
      const ids = outfit.outfit_items.map((link: { item_id: string }) => link.item_id)
      if (outfit.rating >= 4) {
        const score = explicitOutfitScore(outfit.feedback_reasons || [])
        const bonus = score === null ? 2 : Math.max(0, score - 3)
        ids.forEach((id: string) => { value.itemScores[id] = (value.itemScores[id] || 0) + bonus })
      }
      if (outfit.rating <= 2) value.rejectedCombos.push(ids)
      if (outfit.rating) value.featureWeights = learnFeatureWeights(value.featureWeights, outfit.rating, outfit.feedback_reasons || [])
      return value
    }, { itemScores: {}, rejectedCombos: [], featureWeights: {} })
    const currentKey = [...session.item_ids].sort().join(':')
    const request = session.request as OutfitRequest & { apparentTemperature?: number | null }
    const legacyTemperature = { 'Мороз': -5, 'Холодно': 3, 'Прохладно': 12, 'Тепло': 21, 'Жарко': 27 }
    const temperature = request.apparentTemperature === undefined ? legacyTemperature[request.weather as keyof typeof legacyTemperature] ?? null : request.apparentTemperature
    const next = dailyOutfitCandidates(uniqueDemoItems((wardrobe || []) as Item[]), temperature, request.rain, preferences)
      .find((candidate) => candidate.items.map((item) => item.id).sort().join(':') !== currentKey)
    if (next) {
      const { error: updateError } = await admin.from('telegram_widget_sessions').update({ item_ids: next.items.map((item) => item.id) }).eq('id', session.id)
      if (updateError) notice = 'Не удалось заменить образ. Попробуйте ещё раз.'
      else {
        items = next.items
        notice = 'Подобрала другой образ'
      }
    } else notice = 'Другого подходящего образа пока нет'
  } else notice = status === 'worn' ? 'Образ уже отмечен' : 'Оценка уже сохранена'

  const widgetItems = await signItemPhotos(items)
  const state = outfitWidgetState(session.id, widgetItems, status, appUrl)
  if (context.widget) {
    const target = context.inlineMessageId ? { inline_message_id: context.inlineMessageId } : { chat_id: context.chatId, message_id: context.messageId }
    await telegram(token, 'editMessageWidgetData', { ...target, chat_data: JSON.stringify(state) })
    await telegram(token, 'answerWidgetQuery', { widget_query_id: context.queryId, data: JSON.stringify({ notice }) })
  } else {
    if (context.chatId && context.messageId && parsed.action === 'next' && status === 'ready') {
      await telegram(token, 'editMessageMedia', {
        chat_id: context.chatId, message_id: context.messageId,
        media: { type: 'photo', media: `${appUrl}/api/telegram/outfit-card/${session.id}?token=${outfitCardToken(session.id)}&v=${Date.now()}`, caption: morningOutfitMessage(items) },
        reply_markup: { inline_keyboard: [[
          { text: 'Надену сегодня', callback_data: `w:wear:${session.id}` },
          { text: 'Другой образ', callback_data: `w:next:${session.id}` },
        ], [{ text: 'Не моё', callback_data: `w:nope:${session.id}` }, { text: 'Открыть приложение', web_app: { url: recommendUrl } }]] },
      })
    }
    await telegram(token, 'answerCallbackQuery', { callback_query_id: context.queryId, text: notice })
  }
  return true
}

export async function POST(request: Request) {
  if (request.headers.get('x-telegram-bot-api-secret-token') !== process.env.TELEGRAM_WEBHOOK_SECRET) {
    return new Response('Unauthorized', { status: 401 })
  }

  const update = await request.json() as TelegramUpdate
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) return new Response('Bot token is missing', { status: 500 })

  const widget = update.widget_query
  if (widget && widget.type.type === 'data') {
    const handled = await handleOutfitAction(token, widget.data, {
      userId: widget.from.id, queryId: widget.id, widget: true,
      chatId: widget.chat?.id, messageId: widget.message_id, inlineMessageId: widget.inline_message_id,
    })
    if (!handled) await telegram(token, 'answerWidgetQuery', { widget_query_id: widget.id, data: JSON.stringify({ error: 'Действие недоступно' }) })
    return Response.json({ ok: true })
  }

  const callback = update.callback_query
  if (callback && await handleOutfitAction(token, callback.data || '', {
    userId: callback.from.id, queryId: callback.id, widget: false,
    chatId: callback.message?.chat.id, messageId: callback.message?.message_id,
  })) return Response.json({ ok: true })

  if (callback && callback.from.id === allowedTelegramUserIds()[0] && callback.data?.startsWith('laundry:')) {
    const admin = getSupabaseAdmin()
    const since = moscowDayStart()
    const { data: worn } = await admin.from('items').select('id').gte('last_worn_at', since.toISOString())
    const ids = worn?.map((item) => item.id) || []
    const returnAt = new Date(); returnAt.setDate(returnAt.getDate() + 2)
    let laundryError = ids.length ? (await admin.rpc('set_items_laundry', {
      p_item_ids: ids,
      p_since: since.toISOString(),
      p_laundry: callback.data === 'laundry:all',
      p_return_at: returnAt.toISOString(),
    })).error : null
    if (laundryError?.code === 'PGRST202') { const fallback = await setItemsLaundry(ids, since.toISOString(), callback.data === 'laundry:all', returnAt.toISOString()); laundryError = fallback as typeof laundryError }
    await telegram(token, 'answerCallbackQuery', {
      callback_query_id: callback.id,
      text: laundryError ? 'Не удалось сохранить. Попробуйте ещё раз.' : callback.data === 'laundry:all' ? 'Отправила в стирку 🧺' : 'Оставила доступными ✨',
    })
    return Response.json({ ok: true })
  }
  if (callback) {
    await telegram(token, 'answerCallbackQuery', { callback_query_id: callback.id, text: 'Это действие доступно только владелице гардероба' })
    return Response.json({ ok: true })
  }
  const message = update.message
  if (!message || !message.from?.id || message.chat.id !== message.from.id || !allowedTelegramUserIds().includes(message.from.id)) return Response.json({ ok: true })

  const isOwner = message.from.id === allowedTelegramUserIds()[0]
  const isStart = /^\/start(?:@\w+)?(?:\s|$)/.test(message.text || '')
  let reply = botReply(message.text)
  let shouldRememberWelcome = false
  if (isStart && isOwner) {
    const { data: state, error } = await getSupabaseAdmin().from('telegram_user_state')
      .select('welcome_shown_at').eq('telegram_user_id', message.from.id).maybeSingle()
    if (error) return new Response('Unable to verify Telegram onboarding', { status: 503 })
    reply = state?.welcome_shown_at ? helpMessage : welcomeMessage
    shouldRememberWelcome = !state?.welcome_shown_at
  } else if (isStart) reply = helpMessage

  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: message.chat.id,
      text: reply,
      reply_markup: {
        inline_keyboard: [[{ text: 'Открыть гардероб', web_app: { url: todayUrl } }]],
      },
    }),
  })

  if (response.ok && shouldRememberWelcome) {
    const { error } = await getSupabaseAdmin().from('telegram_user_state').upsert({
      telegram_user_id: message.from.id,
      welcome_shown_at: new Date().toISOString(),
    })
    if (error) return new Response('Unable to save Telegram onboarding', { status: 503 })
  }

  return response.ok ? Response.json({ ok: true }) : new Response('Telegram API error', { status: 502 })
}
