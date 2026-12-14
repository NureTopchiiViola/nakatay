package com.nakatay.backend.services;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class MailService {

    private final JavaMailSender mailSender;

    @Value("${spring.mail.username:}")
    private String fromAddress;

    @Async
    public void sendOrderStatusUpdate(String toEmail, Long orderId, String vehicleName, String newStatus) {
        if (toEmail == null || toEmail.isBlank() || fromAddress.isBlank()) {
            return;
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromAddress);
        message.setTo(toEmail);
        message.setSubject("NAKATAY: Оновлено статус заявки №" + orderId);
        message.setText(
                "Вітаємо!\n\n"
                + "Статус вашої заявки №" + orderId + " (" + vehicleName + ") змінено на: " + newStatus + ".\n\n"
                + "Команда NAKATAY"
        );

        mailSender.send(message);
    }

    @Async
    public void sendTestDriveStatusUpdate(
            String toEmail,
            Long testDriveId,
            String carInfo,
            String scheduledAt,
            String newStatus
    ) {
        if (toEmail == null || toEmail.isBlank() || fromAddress.isBlank()) {
            return;
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromAddress);
        message.setTo(toEmail);
        message.setSubject("NAKATAY: Оновлено статус запису на тест-драйв №" + testDriveId);
        message.setText(
                "Вітаємо!\n\n"
                + "Статус вашого запису на тест-драйв №" + testDriveId
                + " (" + carInfo + ", заплановано на " + scheduledAt + ") змінено на: " + newStatus + ".\n\n"
                + "Команда NAKATAY"
        );

        mailSender.send(message);
    }
}