package com.nakatay.backend.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.models.CustomerOrder;
import com.nakatay.backend.models.Role;
import com.nakatay.backend.models.TestDrive;
import com.nakatay.backend.models.User;
import com.nakatay.backend.repositories.CarTrimRepository;
import com.nakatay.backend.repositories.OrderRepository;
import com.nakatay.backend.repositories.TestDriveRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class StatusNotificationTest {
    private final User admin = User.builder().id(1L).role(Role.ADMIN).build();
    private final JavaMailSender sender = mock(JavaMailSender.class);
    private final MailService mail = new MailService(sender);

    StatusNotificationTest() {
        ReflectionTestUtils.setField(mail, "fromAddress", "nakatay@example.test");
    }

    @Test
    void emailsTheOrderContactAfterAnAdminChangesItsStatus() {
        var repository = mock(OrderRepository.class);
        var service = new OrderService(repository, mock(CarTrimRepository.class), new ObjectMapper(),
                mock(ConfigurationPricing.class), mock(PromoCodeService.class), mail);
        var order = new CustomerOrder();
        order.setId(61L);
        order.setVehicleName("BMW 328i Sport");
        order.setSelectedOptions("[]");
        order.setStatus("NEW");
        order.setContactEmail("buyer@example.test");
        when(repository.findById(61L)).thenReturn(Optional.of(order));
        when(repository.save(order)).thenReturn(order);

        var updated = service.updateOrderStatus(admin, 61L, "completed");

        verify(repository).save(order);
        assertEquals("completed", updated.status());
        assertMessage("buyer@example.test", "NAKATAY: Оновлено статус заявки №61", "BMW 328i Sport", "COMPLETED");
    }

    @Test
    void emailsTheTestDriveCustomerAfterAnAdminConfirmsTheBooking() {
        var repository = mock(TestDriveRepository.class);
        var service = new TestDriveService(mock(CarTrimRepository.class), repository,
                mock(TestDriveAvailabilityService.class), mail);
        var trim = new CarTrim();
        trim.setId(42L);
        trim.setTrimName("Sport");
        var booking = new TestDrive();
        booking.setId(77L);
        booking.setCarTrim(trim);
        booking.setUser(User.builder().email("driver@example.test").build());
        booking.setStatus("PENDING");
        booking.setScheduledAt(Instant.parse("2035-06-05T10:00:00Z"));
        when(repository.findById(77L)).thenReturn(Optional.of(booking));
        when(repository.save(booking)).thenReturn(booking);

        var updated = service.updateTestDriveStatus(admin, 77L, "confirmed");

        verify(repository).save(booking);
        assertEquals("CONFIRMED", updated.status());
        assertMessage("driver@example.test", "NAKATAY: Оновлено статус запису на тест-драйв №77", "Sport", "CONFIRMED");
    }

    private void assertMessage(String recipient, String subject, String car, String status) {
        var sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(sender).send(sent.capture());
        var message = sent.getValue();
        assertEquals("nakatay@example.test", message.getFrom());
        assertArrayEquals(new String[]{recipient}, message.getTo());
        assertEquals(subject, message.getSubject());
        assertTrue(message.getText().contains(car));
        assertTrue(message.getText().contains(status));
    }
}
